import { describe, expect, it } from "vitest";
import {
  EXAM_FORMS,
  EXAM_ITEMS,
  EXAM_PARTS,
  examForm,
  getExamItem,
  getObjective,
  hasExam,
  ITEM_KIND_SKILL,
  ITEMS,
  type Item,
  type ItemTest,
  itemIdSchema,
  MISTAKES,
  PLACEMENT_ITEMS,
  skillSchema,
} from "../src/index.ts";
import { runPython } from "./python.ts";

/**
 * The exam bank: three fixed versions per written exam, apart from the practice and placement items, and the same
 * eval as the other banks (every reference solution passes, every starter or buggy program fails, every predicted
 * output is the real one).
 */

function failures(source: string, tests: readonly ItemTest[]): string[] {
  return tests.flatMap((test) => {
    const result = runPython(source, test.stdin);
    if (result.error !== null) return [`${test.name}: ${result.error}`];
    return result.stdout === test.stdout ? [] : [`${test.name}: printed ${JSON.stringify(result.stdout)}`];
  });
}

type CodeItem = Extract<Item, { kind: "code_exercise" | "fix_bug" }>;
const codeItems = EXAM_ITEMS.filter(
  (item): item is CodeItem => item.kind === "code_exercise" || item.kind === "fix_bug",
);

describe("the exam bank", () => {
  it("has permanent ids from 201, apart from the practice and placement items", () => {
    const ids = EXAM_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const others = new Set([...ITEMS, ...PLACEMENT_ITEMS].map((item) => item.id));
    for (const item of EXAM_ITEMS) {
      expect(itemIdSchema.safeParse(item.id).success, item.id).toBe(true);
      expect(others.has(item.id), item.id).toBe(false);
      expect(Number(item.id.split("-")[2]), item.id).toBeGreaterThanOrEqual(201);
      expect(item.id.split("-")[1], item.id).toBe(item.band.toLowerCase());
      expect(getObjective(item.objective)?.band, item.id).toBe(item.band);
      expect(getExamItem(item.id)).toBe(item);
    }
  });

  it("gives every written exam three versions that share no item and ask every skill", () => {
    expect(hasExam("P1")).toBe(true);
    expect(hasExam("P2")).toBe(false);
    for (const [band, forms] of Object.entries(EXAM_FORMS)) {
      expect(forms?.map((form) => form.version)).toEqual([1, 2, 3]);
      const seen = new Set<string>();
      for (const form of forms ?? []) {
        expect(examForm(form.band, form.version)).toBe(form);
        expect(form.band).toBe(band);
        expect(form.items.read_code.length + form.items.concepts.length, `${band} v${form.version}`).toBe(12);
        expect(form.items.write_code, `${band} v${form.version}`).toHaveLength(4);
        expect(form.items.debug, `${band} v${form.version}`).toHaveLength(2);
        for (const skill of skillSchema.options) {
          for (const id of form.items[skill]) {
            const item = getExamItem(id);
            expect(item, id).toBeDefined();
            expect(item && ITEM_KIND_SKILL[item.kind], id).toBe(skill);
            expect(item?.band, id).toBe(band);
            expect(seen.has(id), id).toBe(false);
            seen.add(id);
          }
        }
      }
      expect(seen.size).toBe(EXAM_ITEMS.filter((item) => item.band === band).length);
    }
  });

  it("splits the exam in three parts that cover the four skills once", () => {
    expect(EXAM_PARTS.map((part) => part.part)).toEqual([1, 2, 3]);
    expect(EXAM_PARTS.flatMap((part) => part.skills).sort()).toEqual([...skillSchema.options].sort());
  });

  it("writes every prompt and a short title in both languages and gives closed items four options", () => {
    for (const item of EXAM_ITEMS) {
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

  it("shows one test of each code item, hides at least one, and names a known mistake for each bug", () => {
    const mistakes = new Set(MISTAKES.map((mistake) => mistake.code));
    for (const item of codeItems) {
      expect(item.tests[0]?.hidden, item.id).toBeFalsy();
      expect(
        item.tests.some((test) => test.hidden),
        item.id,
      ).toBe(true);
      expect(new Set(item.tests.map((test) => test.name)).size, item.id).toBe(item.tests.length);
      if (item.kind === "fix_bug") expect(mistakes.has(item.mistake), item.id).toBe(true);
    }
  });
});

describe("exam reference solutions pass every test", () => {
  for (const item of codeItems) {
    it(item.id, () => {
      expect(failures(item.solution, item.tests)).toEqual([]);
    });
  }
});

describe("exam starting code fails at least one test", () => {
  for (const item of codeItems) {
    it(item.id, () => {
      expect(failures(item.kind === "fix_bug" ? item.code : item.starter, item.tests).length).toBeGreaterThan(0);
      // The endless countdown fails by hitting the runner's 5 s limit, test by test.
    }, 30_000);
  }
});

describe("exam fix_bug items need a small fix", () => {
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

describe("exam predicted outputs match the real output", () => {
  for (const item of EXAM_ITEMS) {
    if (item.kind !== "predict_output") continue;
    it(item.id, () => {
      const result = runPython(item.code, item.stdin);
      expect(result.timedOut).toBe(false);
      expect(item.options[item.answer]).toBe(result.stdout);
      expect(item.options.filter((option) => option === result.stdout)).toHaveLength(1);
    });
  }
});
