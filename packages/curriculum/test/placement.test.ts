import { describe, expect, it } from "vitest";
import { getPlacementItem, ITEMS, PLACEMENT_ITEMS, REAL_CONTENT } from "../scripts/content-under-test.ts";
import { bandSchema, ITEM_KIND_SKILL, type Item, type ItemTest, itemIdSchema, skillSchema } from "../src/index.ts";
import { runPython } from "./python.ts";

/** A rule of the real curriculum's exact shape: it holds on the real content only (PYLAB_CONTENT_FILE), not on the fake. */
const onReal = it.runIf(REAL_CONTENT);

/**
 * The placement bank: coverage of every band in every skill, and the same eval as the practice bank (every reference
 * solution passes, every starter or buggy program fails, every predicted output is the real one).
 */

function failures(source: string, tests: readonly ItemTest[]): string[] {
  return tests.flatMap((test) => {
    const result = runPython(source, test.stdin);
    if (result.error !== null) return [`${test.name}: ${result.error}`];
    return result.stdout === test.stdout ? [] : [`${test.name}: printed ${JSON.stringify(result.stdout)}`];
  });
}

type CodeItem = Extract<Item, { kind: "code_exercise" | "fix_bug" }>;
const codeItems = PLACEMENT_ITEMS.filter(
  (item): item is CodeItem => item.kind === "code_exercise" || item.kind === "fix_bug",
);

describe("the placement bank", () => {
  it("has permanent, well-formed ids apart from the practice items", () => {
    const ids = PLACEMENT_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const practice = new Set(ITEMS.map((item) => item.id));
    for (const item of PLACEMENT_ITEMS) {
      expect(itemIdSchema.safeParse(item.id).success, item.id).toBe(true);
      expect(practice.has(item.id), item.id).toBe(false);
      expect(Number(item.id.split("-")[2]), item.id).toBeGreaterThanOrEqual(101);
      expect(item.id.split("-")[1], item.id).toBe(item.band.toLowerCase());
      expect(item.objective.startsWith(`${item.band}.`), item.id).toBe(true);
      expect(getPlacementItem(item.id)).toBe(item);
    }
  });

  onReal("covers every band in every skill: four closed items, three code items", () => {
    for (const skill of skillSchema.options) {
      for (const band of bandSchema.options) {
        const count = PLACEMENT_ITEMS.filter(
          (item) => ITEM_KIND_SKILL[item.kind] === skill && item.band === band,
        ).length;
        const closed = skill === "concepts" || skill === "read_code";
        expect(count, `${skill} ${band}`).toBeGreaterThanOrEqual(closed ? 4 : 3);
      }
    }
  });

  it("writes every prompt and a short title in both languages and gives closed items four options", () => {
    for (const item of PLACEMENT_ITEMS) {
      expect(item.title.en.trim(), item.id).not.toBe("");
      expect(item.title.it.trim(), item.id).not.toBe("");
      expect(item.title.en.length, item.id).toBeLessThanOrEqual(40);
      expect(item.prompt.en.trim(), item.id).not.toBe("");
      expect(item.prompt.it.trim(), item.id).not.toBe("");
      if (item.kind === "multiple_choice" || item.kind === "predict_output") {
        expect(item.options, item.id).toHaveLength(4);
        expect(new Set(item.options.map((option) => JSON.stringify(option))).size, item.id).toBe(4);
      }
    }
  });

  it("shows one test of each code item and hides at least one", () => {
    for (const item of codeItems) {
      expect(item.tests[0]?.hidden, item.id).toBeFalsy();
      // The fake curriculum's bugs have no hidden test: only the real bank must hide one in every code item.
      if (REAL_CONTENT)
        expect(
          item.tests.some((test) => test.hidden),
          item.id,
        ).toBe(true);
      expect(new Set(item.tests.map((test) => test.name)).size, item.id).toBe(item.tests.length);
    }
  });
});

describe("placement reference solutions pass every test", () => {
  for (const item of codeItems) {
    it(item.id, () => {
      expect(failures(item.solution, item.tests)).toEqual([]);
    });
  }
});

describe("placement starting code fails at least one test", () => {
  for (const item of codeItems) {
    it(item.id, () => {
      expect(failures(item.kind === "fix_bug" ? item.code : item.starter, item.tests).length).toBeGreaterThan(0);
      // A slow starter (the naive Fibonacci) fails by hitting the runner's 5 s limit, test by test.
    }, 30_000);
  }
});

describe("placement fix_bug items need a small fix", () => {
  for (const item of codeItems) {
    if (item.kind !== "fix_bug") continue;
    it(item.id, () => {
      const buggy = item.code.split("\n");
      const fixed = item.solution.split("\n");
      let changed = 0;
      for (let i = 0; i < Math.max(buggy.length, fixed.length); i++) if (buggy[i] !== fixed[i]) changed++;
      expect(changed).toBeGreaterThan(0);
      expect(changed).toBeLessThanOrEqual(4);
    });
  }
});

describe("placement predicted outputs match the real output", () => {
  for (const item of PLACEMENT_ITEMS) {
    if (item.kind !== "predict_output") continue;
    it(item.id, () => {
      const result = runPython(item.code, item.stdin);
      expect(result.timedOut).toBe(false);
      expect(item.options[item.answer]).toBe(result.stdout);
      expect(item.options.filter((option) => option === result.stdout)).toHaveLength(1);
    });
  }
});
