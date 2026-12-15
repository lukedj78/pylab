import { describe, expect, it } from "vitest";
import { EXAM_ITEMS, ITEMS, PLACEMENT_ITEMS } from "../scripts/content-under-test.ts";
import {
  AI_FIXTURE_ITEM,
  aiRecordingLeaks,
  assembleItem,
  lessonSchema,
  publicItemSchema,
  splitItem,
} from "../src/index.ts";

describe("recorded responses of the simulated model (#231)", () => {
  it("are part of the public content, and come back with the item", () => {
    const { public: shown, key } = splitItem(AI_FIXTURE_ITEM);
    expect(shown).toMatchObject({ ai: AI_FIXTURE_ITEM.ai });
    expect(key).not.toHaveProperty("ai");
    expect(assembleItem(shown, key)).toEqual(AI_FIXTURE_ITEM);
  });

  it("do not reveal the hidden tests or the solution: the public part holds neither", () => {
    const shown = JSON.stringify(splitItem(AI_FIXTURE_ITEM).public);
    const hidden = AI_FIXTURE_ITEM.tests.filter((test) => test.hidden);
    expect(hidden.length).toBeGreaterThan(0);
    for (const test of hidden) {
      expect(shown).not.toContain(test.stdin?.trim());
      expect(shown).not.toContain(test.name);
    }
    expect(shown).not.toContain("response.data[");
    expect(aiRecordingLeaks(AI_FIXTURE_ITEM)).toEqual([]);
  });

  it("find a recording that quotes a hidden input or a line of the solution", () => {
    const quotesInput = {
      ...AI_FIXTURE_ITEM,
      ai: [{ match: { contains: ["It broke after a week"] }, response: { data: { label: "negative" } } }],
    };
    expect(aiRecordingLeaks(quotesInput)).toEqual(["the input of hidden test an unhappy customer"]);
    const quotesSolution = {
      ...AI_FIXTURE_ITEM,
      ai: [{ match: {}, response: { text: 'Try: print(response.data["label"])' } }],
    };
    expect(aiRecordingLeaks(quotesSolution)).toEqual(["a line of the reference solution"]);
  });

  it("leak nothing in today's banks", () => {
    for (const item of [...ITEMS, ...EXAM_ITEMS, ...PLACEMENT_ITEMS]) {
      expect(aiRecordingLeaks(item), item.id).toEqual([]);
    }
  });

  it("must each give an answer: an empty recorded response is refused", () => {
    const shown = splitItem(AI_FIXTURE_ITEM).public;
    expect(publicItemSchema.safeParse({ ...shown, ai: [{ match: {}, response: {} }] }).success).toBe(false);
    expect(
      publicItemSchema.safeParse({ ...shown, ai: [{ match: { role: "model" }, response: { text: "x" } }] }).success,
    ).toBe(false);
  });

  it("can go with a lesson's example too", () => {
    const lesson = {
      id: "p3-m1-l1",
      title: { en: "x", it: "x" },
      minutes: 10,
      objectives: ["P3.MOD.1"],
      introduces: [],
      discover: {
        text: { en: "x", it: "x" },
        example: { code: "import pylab_ai", stdout: "", ai: [{ match: {}, response: { text: "Ciao" } }] },
      },
      practice: ["ex-p1-01"],
      check: ["ex-p1-02"],
      remember: { en: "x", it: "x" },
    };
    expect(lessonSchema.safeParse(lesson).success).toBe(true);
  });
});
