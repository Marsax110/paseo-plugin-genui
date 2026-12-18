import { describe, expect, it } from "vitest";
import { planMessage, type PlanStep } from "./core/decisions";
import type { Action } from "./core/types";
import { appendNote } from "./logic/button-state";

const send = (text: string): Action => ({ kind: "action", type: "send", text });

const step = (title: string): PlanStep => ({
  title,
  detail: null,
  files: [],
  risk: null,
  estimate: null,
  amount: null,
  optional: false,
});

describe("attached note on a component's own send button", () => {
  it("appends the note after a multiline Form-style message", () => {
    const formText = "1. 真实需求的定义: 后台库存不足也属于真实需求\n2. 未知付费结果的重产策略: 最多额外一轮受控生产";
    expect(appendNote([send(formText)], "第 3 项我再想想").actions).toEqual([
      send(`${formText}\n\n第 3 项我再想想`),
    ]);
  });

  it("sends just the note when the preset message is empty", () => {
    expect(appendNote([send("")], "先别开始").actions).toEqual([send("先别开始")]);
  });
});

describe("planMessage with the attached note", () => {
  const steps = [step("Build"), step("Ship")];

  it("adds the note after approving every step", () => {
    expect(planMessage(steps, [true, true], "先做 Build")).toBe("Go ahead with the plan. Note: 先做 Build");
  });

  it("keeps the note when some steps are skipped", () => {
    expect(planMessage(steps, [true, false], "Ship 等我确认")).toBe(
      "Go ahead with step 1. Skip 2 (Ship). Note: Ship 等我确认",
    );
  });

  it("sends only the note when nothing is checked", () => {
    expect(planMessage(steps, [false, false], "先别开始")).toBe("Don't start the plan yet. Note: 先别开始");
  });

  it("is empty with no steps checked and no note", () => {
    expect(planMessage(steps, [false, false], "")).toBe("");
  });
});
