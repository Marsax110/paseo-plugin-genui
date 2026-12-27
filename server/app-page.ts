// Community workaround. Configure one trusted interface in shared/mobile-host.ts.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { isIPv4 } from "node:net";

const ttl = 2 * 60 * 60 * 1000;
const policy = [
  "sandbox allow-scripts", "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  "img-src data: blob:", "media-src data: blob:", "font-src data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join("; ");

export function allowedHost(host: string) {
  if (!isIPv4(host)) return false;
  const [a, b] = host.split(".").map(Number);
  return host === "127.0.0.1" || a === 10 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

export function createAppPages(host: string, now = Date.now) {
  const pages = new Map<string, { html: string; expires: number }>();
  const prune = () => {
    for (const [path, page] of pages) if (page.expires <= now()) pages.delete(path);
  };
  const server = createServer((req, res) => {
    const page = pages.get(req.url ?? "");
    if (!page || page.expires <= now() || (req.method !== "GET" && req.method !== "HEAD")) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": policy,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : page.html);
  });
  let ready: Promise<number> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  function listen() {
    return new Promise<number>((resolve, reject) => {
      function fail(error: Error) {
        server.off("listening", listening);
        reject(error);
      }
      function listening() {
        server.off("error", fail);
        const address = server.address();
        if (!address || typeof address === "string") return reject(new Error("Missing HTTP address"));
        timer = setInterval(prune, 60_000);
        timer.unref();
        resolve(address.port);
      }
      server.once("error", fail).once("listening", listening).listen(0, host);
    }).catch((error) => {
      ready = undefined;
      throw error;
    });
  }
  return {
    async register(html: string) {
      if (closed || !allowedHost(host)) throw new Error("Configure a private IPv4 address first");
      if (!html || Buffer.byteLength(html) > 1_048_576) throw new Error("Invalid page size");
      const port = await (ready ??= listen());
      if (closed) throw new Error("Page server stopped");
      prune();
      if (pages.size >= 50) pages.delete(pages.keys().next().value!);
      const path = `/app/${randomUUID()}`;
      pages.set(path, { html, expires: now() + ttl });
      return `http://${host}:${port}${path}`;
    },
    async close() {
      closed = true;
      pages.clear();
      await ready?.catch(() => undefined);
      clearInterval(timer);
      if (server.listening) {
        await new Promise<void>((resolve) => {
          server.close(() => resolve());
          // A browser may hold an unused speculative connection open.
          server.closeAllConnections();
        });
      }
    },
  };
}
