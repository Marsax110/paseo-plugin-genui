import { expect, it, vi } from "vitest";
import { Markdown } from "@getpaseo/plugin/client/ui";
import { Diagram } from "./diagram";
import { buildFullInstructions } from "../../shared/instructions";
import { compile } from "../../shared/core";

vi.mock("@getpaseo/plugin/client/ui", () => ({ Markdown: () => null }));
vi.mock("@getpaseo/plugin/client/react-native", () => ({}));
vi.mock("react-native", () => ({}));
vi.mock("../runtime", () => ({}));
vi.mock("../host-scroll", () => ({ ScrollView: () => null }));
vi.mock("../typography", () => ({ Text: () => null }));
vi.mock("../markdown", () => ({}));
vi.mock("../node-renderer", () => ({}));

it.each([
  "flowchart LR\nsubgraph 服务\nA[请求] --> B{成功?}\nend\nB -->|否| A",
  "sequenceDiagram\n用户->>服务: 登录",
  "stateDiagram-v2\n[*] --> Ready",
])("delegates the complete source to Paseo Markdown: %s", (mermaid) => {
  const element = Diagram({ props: { mermaid } });
  expect(element.type).toBe(Markdown);
  expect(element.props.children).toBe(`\`\`\`mermaid\n${mermaid}\n\`\`\``);
});

it("keeps embedded fences inside a single Mermaid block", () => {
  const mermaid = "flowchart TD\n```\n# label";
  expect(Diagram({ props: { mermaid } }).props.children).toBe("````mermaid\n" + mermaid + "\n````");
});

it("only selects the interactive renderer for usable details", () => {
  const mermaid = "flowchart LR\nA --> B";
  for (const details of [{}, { A: " " }, { B: [] }]) {
    expect(Diagram({ props: { mermaid, details } }).type).toBe(Markdown);
  }
  const element = Diagram({ props: { mermaid, details: { A: "说明" } } });
  expect(element.type).not.toBe(Markdown);
  expect(element.props.source).toBe(mermaid);
  expect(element.props.details).toEqual([{ key: "A", parts: ["说明"] }]);
});

it.each([true, false])("shows a compilable inline Diagram with web lookups %s", (web) => {
  const prompt = buildFullInstructions(web);
  expect(prompt).not.toContain("Use gen-ui Diagram only");
  const example = prompt.split("```ui\n").map(s => s.split("```")[0]!).find(s => s.startsWith('Card("How a login is handled"'));
  expect(example).toContain('Diagram("flowchart');
  expect(compile(example!).diagnostics).toEqual([]);
});
