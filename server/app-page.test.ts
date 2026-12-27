import { createConnection } from "node:net";
import { once } from "node:events";
import { expect, it } from "vitest";
import { allowedHost, createAppPages } from "./app-page";

it("requires an explicit local IPv4 and never falls back", async () => {
  for (const host of ["", "0.0.0.0", "::", "example.com", "100.128.0.1", "172.32.0.1", "192.168.2.999"]) {
    expect(allowedHost(host)).toBe(false);
    await expect(createAppPages(host).register("hi")).rejects.toThrow(/IPv4/);
  }
  for (const host of ["100.64.0.1", "100.127.0.1", "192.168.1.1", "10.0.0.2", "172.31.1.2"]) {
    expect(allowedHost(host)).toBe(true);
  }
});

it("serves isolated, expiring links and stops on cleanup", async () => {
  let time = 0;
  const pages = createAppPages("127.0.0.1", () => time);
  try {
    const [a, b] = await Promise.all([pages.register("one"), pages.register("two")]);
    expect(a).not.toBe(b);
    expect(new URL(a).origin).toBe(new URL(b).origin);
    const response = await fetch(a);
    expect(await response.text()).toBe("one");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-security-policy")).toContain("sandbox allow-scripts;");
    expect(await (await fetch(b)).text()).toBe("two");
    expect((await fetch(a, { method: "HEAD" })).status).toBe(200);
    expect((await fetch(a, { method: "POST" })).status).toBe(404);
    expect((await fetch(a + "?x")).status).toBe(404);
    expect((await fetch(new URL("/", a))).status).toBe(404);
    time += 7_200_000;
    expect((await fetch(a)).status).toBe(404);
  } finally {
    await pages.close();
  }
  await expect(pages.register("three")).rejects.toThrow();
});

it("closes even if a browser has preconnected without sending a request", async () => {
  const pages = createAppPages("127.0.0.1");
  const url = new URL(await pages.register("hi"));
  const socket = createConnection(Number(url.port), url.hostname);
  try {
    await once(socket, "connect");
    // Ensure the listener has accepted the earlier TCP connection.
    expect(await (await fetch(url)).text()).toBe("hi");
    const disconnected = once(socket, "close");
    await pages.close();
    await disconnected;
  } finally {
    socket.destroy();
    await pages.close();
  }
});

it("limits UTF-8 bytes and evicts the oldest of 51 pages", async () => {
  const pages = createAppPages("127.0.0.1");
  try {
    await expect(pages.register("é".repeat(524_289))).rejects.toThrow(/size/);
    const first = await pages.register("first");
    for (let i = 0; i < 50; i++) await pages.register(String(i));
    expect((await fetch(first)).status).toBe(404);
  } finally {
    await pages.close();
  }
});
