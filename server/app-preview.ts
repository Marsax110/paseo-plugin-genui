import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import type { RpcInput } from "@getpaseo/plugin";
import type { appPreviewRpc } from "../shared/rpc";
import { packagePath } from "./data-source";

type Input = RpcInput<typeof appPreviewRpc>;
type Image = { ok: true; dataUrl: string; width: number; height: number; clipped: boolean };
type Preview = Image | { ok: false; error: string };
const URL = "https://preview.invalid/";
const CSP =
  "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
const MAX_HEIGHT = 3000;
const MAX_WIDTH = 1024;

// Keep the optional Electron types in Playwright out of the plugin bundle.
type PreviewRoute = {
  request(): { url(): string };
  abort(): Promise<void>;
  fulfill(response: { contentType: string; headers: Record<string, string>; body: string }): Promise<void>;
};

async function capture({ html, styles }: Input): Promise<Preview> {
  // Load Playwright from its installed package so its driver assets stay beside it.
  const { chromium } = createRequire(packagePath("package.json"))("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", chromiumSandbox: true, timeout: 8000 });
  const timer = setTimeout(() => void browser.close().catch(() => {}), 10000);
  try {
    const context = await browser.newContext({
      viewport: { width: 540, height: 320 },
      deviceScaleFactor: 2,
      javaScriptEnabled: false,
      offline: true,
      serviceWorkers: "block",
      acceptDownloads: false,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    let served = false;
    await context.route("**/*", (route: PreviewRoute) => {
      if (served || route.request().url() !== URL) return route.abort();
      served = true;
      return route.fulfill({
        contentType: "text/html; charset=utf-8",
        headers: { "Content-Security-Policy": CSP, "X-DNS-Prefetch-Control": "off" },
        body: `<!doctype html>${styles}${html}`,
      });
    });
    await page.goto(URL);
    // Only this fixed measurement runs in the browser. Never evaluate the supplied HTML as code.
    const measure = (): Promise<{ width: number; height: number }> =>
      page.evaluate(`document.fonts.ready.then(() => ({
      width: document.documentElement.scrollWidth,
      height: Math.ceil(Math.max(document.documentElement.getBoundingClientRect().height, document.body.scrollHeight))
    }))`);
    let size = await measure();
    const width = Math.min(MAX_WIDTH, size.width);
    if (width > 540) {
      await page.setViewportSize({ width, height: 320 });
      size = await measure();
    }
    if (!size.height) return { ok: false, error: "没有静态画面，请在桌面端运行。" };
    const height = Math.min(MAX_HEIGHT, size.height);
    await page.setViewportSize({ width, height });
    const bytes = await page.screenshot({ type: "jpeg", quality: 90, animations: "disabled" });
    if (bytes.length > 2_000_000) return { ok: false, error: "截图过大，请在桌面端查看。" };
    return {
      ok: true,
      dataUrl: `data:image/jpeg;base64,${bytes.toString("base64")}`,
      width: width * 2,
      height: height * 2,
      clipped: size.width > width || size.height > height,
    };
  } finally {
    clearTimeout(timer);
    await browser.close().catch(() => {});
  }
}

// Timeline remounts can request the same card many times. Serialize launches and bound memory.
export function createAppPreview(render = capture) {
  const cache = new Map<string, Image>();
  const pending = new Map<string, Promise<Preview>>();
  let tail = Promise.resolve();
  return async (input: Input): Promise<Preview> => {
    const key = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const existing = cache.get(key) ?? pending.get(key);
    if (existing) return existing;
    if (pending.size >= 6) return { ok: false, error: "正在生成其他截图，请稍后重试。" };
    const job = tail.then(async (): Promise<Preview> => {
      try {
        const result = await render(input);
        if (result.ok) {
          if (cache.size >= 8) cache.delete(cache.keys().next().value!);
          cache.set(key, result);
        }
        return result;
      } catch {
        return { ok: false, error: "截图失败，请检查主机上的 Chrome 或在桌面端查看。" };
      } finally {
        pending.delete(key);
      }
    });
    pending.set(key, job);
    tail = job.then(() => {});
    return job;
  };
}
