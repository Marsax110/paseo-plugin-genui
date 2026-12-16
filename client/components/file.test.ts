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
