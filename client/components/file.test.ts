import { expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { File } from "./content";
import { openWorkspaceFile } from "../web";

const openFile = vi.fn();
vi.mock("react-native", () => ({ Platform: { OS: "web" }, Pressable: "Pressable", Text: "Text", StyleSheet: {} }));
vi.mock("@getpaseo/plugin/client/react-native", () => ({ Icon: "Icon" }));
vi.mock("@getpaseo/plugin/client/ui", () => ({}));
vi.mock("../runtime", () => ({ useUiRuntime: () => ({ theme: { colors: {} }, openFile }) }));
vi.mock("../markdown", () => ({}));
vi.mock("../node-renderer", () => ({}));
vi.mock("./feedback", () => ({}));
vi.mock("./image-lightbox", () => ({}));

it("cancels raw navigation on the Pressable even when the parent link never receives the click", () => {
  const link = File({ props: { path: "apps/example.user.js", line: 1 } }) as ReactElement<{
    children: ReactElement<{ onPress: (event: Event) => void }>;
  }>;
  const event = new Event("click", { cancelable: true });
  event.stopPropagation();
  link.props.children.props.onPress(event);
  expect(event.defaultPrevented).toBe(true);
  expect(openFile).toHaveBeenCalledExactlyOnceWith("apps/example.user.js", 1);
});

it("reopens the same closed file for each chip without a different URL in between", () => {
  const cwd = "/work/tree";
  const file = `${cwd}/AGENTS.md`;
  let tab: string | undefined;
  let previous = "";
  // Model a router that ignores repeated locations even after the file tab closes.
  const pushState = vi.fn((_, __, url: string) => {
    if (url !== previous) tab = Buffer.from(url.split("file%3A")[1]!, "base64url").toString();
    previous = url;
  });
  const open = vi.fn(({ params }) => { tab = params.path; });
  vi.stubGlobal("window", { location: { pathname: "/h/local/workspace/demo" }, history: { pushState }, dispatchEvent: vi.fn() });
  vi.stubGlobal("PopStateEvent", Event);
  try {
    for (const [path, line] of [["/other/script.js", 1], ["AGENTS.md"], ["AGENTS.md", 10], [file], [file]] as const) {
      tab = undefined;
      expect(openWorkspaceFile(path, cwd, line, { open })).toBe(true);
      expect(tab).toBe(path.startsWith("/") ? path : file);
    }
    expect(open).toHaveBeenCalledTimes(5);
    expect(open).toHaveBeenNthCalledWith(3, { panelId: "paseo/file", params: { path: file, lineStart: 10 } });
    expect(pushState).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("opens relative paths in the agent worktree and keeps absolute paths intact", () => {
  const pushState = vi.fn();
  vi.stubGlobal("window", { location: { pathname: "/h/local/workspace/demo" }, history: { pushState }, dispatchEvent: vi.fn() });
  vi.stubGlobal("PopStateEvent", Event);
  try {
    expect(openWorkspaceFile("apps/example.user.js", "/work/tree")).toBe(true);
    expect(openWorkspaceFile("/other/file.js", "/work/tree")).toBe(true);
    expect(openWorkspaceFile("apps/example.user.js")).toBe(false);
    expect(openWorkspaceFile("../outside", "/work/tree")).toBe(false);
    expect(pushState.mock.calls.map(([, , url]) => url)).toEqual(
      ["/work/tree/apps/example.user.js", "/other/file.js"].map(path =>
        `/h/local/workspace/demo?open=file%3A${Buffer.from(path).toString("base64url")}`),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
