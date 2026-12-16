import { expect, it, vi } from "vitest";
import { createAppPreview } from "./app-preview";

const input = { html: "<p>Preview</p>", styles: "" };
const image = {
  ok: true as const,
  dataUrl: "data:image/jpeg;base64,test",
  width: 20,
  height: 10,
  clipped: false,
};

it("coalesces concurrent requests, caches completed screenshots and distinguishes styles", async () => {
  const render = vi.fn(async () => image);
  const preview = createAppPreview(render);
  await Promise.all([preview(input), preview(input)]);
  expect(await preview(input)).toEqual(image);
  expect(render).toHaveBeenCalledTimes(1);
  await preview({ ...input, styles: "<style>body{color:red}</style>" });
  expect(render).toHaveBeenCalledTimes(2);
});

it("allows retry after a renderer failure and limits the pending queue", async () => {
  const render = vi.fn(async () => image).mockRejectedValueOnce(new Error("failed"));
  const preview = createAppPreview(render);
  expect((await preview(input)).ok).toBe(false);
  expect(await preview(input)).toEqual(image);
  const requests = Array.from({ length: 7 }, (_, i) => preview({ ...input, html: String(i) }));
  expect((await Promise.all(requests)).map((r) => r.ok)).toEqual([true, true, true, true, true, true, false]);
});

it.runIf(process.env.GENUI_TEST_CHROME === "1")(
  "captures a static SVG offline without running page scripts",
  async () => {
    const preview = createAppPreview();
    const result = await preview({
      styles: "<style>body{margin:0}svg{display:block}</style>",
      html:
        '<svg width="220" height="430"><rect width="220" height="430" fill="red"/></svg>' +
        '<script>document.body.style.height="1200px"</script><img hidden src="https://example.invalid/no.png">',
    });
    expect(result).toMatchObject({ ok: true, width: 1080, height: 860, clipped: false });
    if (result.ok) expect(result.dataUrl).toMatch(/^data:image\/jpeg;base64,\/9j/);
  },
  25000,
);
