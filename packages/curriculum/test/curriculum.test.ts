import { describe, expect, it } from "vitest";
import {
  AI_STEPS,
  getItem,
  ITEMS,
  MISTAKES,
  MODULES,
  nextStep,
  OBJECTIVES,
  pathSteps,
  REAL_CONTENT,
} from "../scripts/content-under-test.ts";
import {
  BLANK,
  fillTemplate,
  ITEM_KIND_PREFIX,
  ITEM_KIND_SKILL,
  type Item,
  itemIdSchema,
  type Lesson,
  type Localized,
  lessonIdSchema,
  normalizeOutput,
  objectiveIdSchema,
  py,
  visibleTests,
} from "../src/index.ts";

/** A rule of the real curriculum's exact shape: it holds on the real content only (PYLAB_CONTENT_FILE), not on the fake. */
const onReal = it.runIf(REAL_CONTENT);

const lessons: readonly Lesson[] = MODULES.flatMap((module) => module.lessons);
const objectiveIds = new Set(OBJECTIVES.map((objective) => objective.id));
/** The objectives of the Python ladder: the AI track's (`A1.DAT.1`) have their own checks (ai-track.test.ts). */
const pythonObjectiveIds = new Set([...objectiveIds].filter((id) => id.startsWith("P")));
/** The objectives some published lesson or project teaches: an AI module in preparation has none yet. */
const taughtObjectives = new Set([...pathSteps(), ...AI_STEPS].flatMap((step) => step.objectives));
/** What an item id names after its kind: the band (`ex-p1-03`), or the AI module (`ex-a1-03`). */
const idSegment = (item: Item) => /^[a-z]+-(a[1-5])-/.exec(item.id)?.[1] ?? item.band.toLowerCase();

function expectLocalized(text: Localized, where: string): void {
  expect(text.en.trim(), `${where} (en)`).not.toBe("");
  expect(text.it.trim(), `${where} (it)`).not.toBe("");
  expect(text.it, `${where}: Italian must be a translation, not a copy`).not.toBe(text.en);
}

describe("ids", () => {
  it("are unique and well formed", () => {
    const itemIds = ITEMS.map((item) => item.id);
    expect(new Set(itemIds).size).toBe(itemIds.length);
    for (const item of ITEMS) {
      expect(itemIdSchema.safeParse(item.id).success, item.id).toBe(true);
      expect(item.id.startsWith(`${ITEM_KIND_PREFIX[item.kind]}-${idSegment(item)}-`), item.id).toBe(true);
    }
    for (const objective of OBJECTIVES) expect(objectiveIdSchema.safeParse(objective.id).success).toBe(true);
    expect(objectiveIds.size).toBe(OBJECTIVES.length);
    const stepIds = [...pathSteps(), ...AI_STEPS].map((step) => step.id);
    expect(new Set(stepIds).size).toBe(stepIds.length);
    for (const id of stepIds) expect(lessonIdSchema.safeParse(id).success, id).toBe(true);
    const codes = MISTAKES.map((mistake) => mistake.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("number items of each kind without gaps, so a missing id is a deliberate removal", () => {
    for (const band of ["p1", "p2", "p3", "p4", "p5", "a1", "a2", "a3", "a4", "a5"]) {
      for (const prefix of Object.values(ITEM_KIND_PREFIX)) {
        const numbers = ITEMS.filter((item) => item.id.startsWith(`${prefix}-${band}-`))
          .map((item) => Number(item.id.split("-")[2]))
          .sort((a, b) => a - b);
        expect(numbers, `${prefix}-${band}`).toEqual(numbers.map((_, index) => index + 1));
      }
    }
  });
});

describe("path structure", () => {
  onReal("has modules of 4 to 6 lessons, each closed by a project", () => {
    for (const module of MODULES) {
      expect(module.lessons.length, module.id).toBeGreaterThanOrEqual(4);
      expect(module.lessons.length, module.id).toBeLessThanOrEqual(6);
      module.lessons.forEach((lesson, index) => {
        expect(lesson.id).toBe(`${module.id}-l${index + 1}`);
      });
      expect(module.project.id).toBe(`${module.id}-project`);
      expectLocalized(module.title, module.id);
      expectLocalized(module.summary, module.id);
    }
  });

  onReal("keeps lessons short: Scopri, three Prova items, one or two Verifica items, Fatto", () => {
    for (const lesson of lessons) {
      expect(lesson.minutes, lesson.id).toBeLessThanOrEqual(12);
      expect(lesson.practice, lesson.id).toHaveLength(3);
      expect(lesson.check.length, lesson.id).toBeGreaterThanOrEqual(1);
      expect(lesson.check.length, lesson.id).toBeLessThanOrEqual(2);
      expectLocalized(lesson.title, lesson.id);
      expectLocalized(lesson.discover.text, lesson.id);
      expectLocalized(lesson.remember, lesson.id);
      expect(lesson.discover.text.en.split(/\s+/).length, `${lesson.id}: Scopri stays short`).toBeLessThanOrEqual(80);
    }
  });

  onReal("uses every item exactly once, and projects use one code exercise", () => {
    const used = [
      ...lessons.flatMap((lesson) => [...lesson.practice, ...lesson.check]),
      ...MODULES.map((module) => module.project.item),
      ...AI_STEPS.flatMap((step) => ("item" in step ? [step.item] : [...step.practice, ...step.check])),
    ];
    expect(new Set(used).size).toBe(used.length);
    expect([...used].sort()).toEqual(ITEMS.map((item) => item.id).sort());
    for (const module of MODULES) {
      const item = getItem(module.project.item);
      expect(item?.kind, module.project.id).toBe("code_exercise");
      if (item?.kind !== "code_exercise") continue;
      expect(item.tests.length, item.id).toBeGreaterThanOrEqual(4);
      expect(item.tests.some((test) => "hidden" in test && test.hidden)).toBe(true);
      expectLocalized(module.project.brief, module.project.id);
    }
  });

  onReal("varies the kinds of item inside each lesson", () => {
    for (const lesson of lessons) {
      const kinds = new Set([...lesson.practice, ...lesson.check].map((id) => getItem(id)?.kind));
      expect(kinds.size, lesson.id).toBeGreaterThanOrEqual(3);
    }
  });

  it("teaches every objective, and an item only checks an objective already taught", () => {
    const taught = new Set<string>();
    for (const step of pathSteps()) {
      for (const objective of step.objectives) expect(objectiveIds.has(objective), step.id).toBe(true);
      if ("discover" in step) for (const objective of step.objectives) taught.add(objective);
      const ids = "discover" in step ? [...step.practice, ...step.check] : [step.item];
      for (const id of ids) {
        const item = getItem(id);
        expect(item, id).toBeDefined();
        expect(taught.has(item?.objective ?? ""), `${id} checks ${item?.objective} before it is taught`).toBe(true);
      }
    }
    expect([...taught].sort()).toEqual([...pythonObjectiveIds].sort());
  });

  it("walks the path in order", () => {
    const steps = pathSteps();
    expect(nextStep(steps[0]?.id ?? "")?.id).toBe(steps[1]?.id);
    expect(nextStep(steps.at(-1)?.id ?? "")).toBeUndefined();
    expect(nextStep("p9-m1-l1")).toBeUndefined();
  });
});

describe("objectives", () => {
  it("are written in both languages", () => {
    for (const objective of OBJECTIVES) {
      expectLocalized(objective.canDo, objective.id);
      expectLocalized(objective.focus, objective.id);
      expect(objective.evidence.checks.length).toBeGreaterThan(0);
    }
  });

  it("have enough items in the bank to meet their evidence, once a lesson teaches them", () => {
    for (const objective of OBJECTIVES.filter((o) => taughtObjectives.has(o.id))) {
      const items = ITEMS.filter((item) => item.objective === objective.id);
      for (const check of objective.evidence.checks) {
        if (check.kind === "closed_accuracy") {
          const closed = items.filter((item) =>
            (check.skills as readonly string[]).includes(ITEM_KIND_SKILL[item.kind]),
          );
          expect(closed.length, objective.id).toBeGreaterThanOrEqual(check.minItems);
        } else {
          const code = items.filter((item) => ITEM_KIND_SKILL[item.kind] === check.skill);
          expect(code.length, objective.id).toBeGreaterThanOrEqual(check.minSolved);
        }
      }
    }
  });

  // A code check is graded on the server only when its item has a hidden test; the others are graded in the browser and
  // never count for the exam (PRD Decisions 6). So every code check can be met by server-graded items, or the exam card
  // could never show the objective as verified (#181).
  onReal("can meet every code check with server-graded items", () => {
    const onPath = new Set([
      ...lessons.flatMap((lesson) => [...lesson.practice, ...lesson.check]),
      ...MODULES.map((module) => module.project.item),
      ...AI_STEPS.flatMap((step) => ("item" in step ? [step.item] : [...step.practice, ...step.check])),
    ]);
    for (const objective of OBJECTIVES.filter((o) => taughtObjectives.has(o.id))) {
      const items = ITEMS.filter((item) => item.objective === objective.id && onPath.has(item.id));
      for (const check of objective.evidence.checks) {
        if (check.kind !== "solved_with_tests") continue;
        const serverGraded = items.filter(
          (item) =>
            ITEM_KIND_SKILL[item.kind] === check.skill &&
            "tests" in item &&
            item.tests.some((test) => "hidden" in test && test.hidden),
        );
        expect(serverGraded.length, `${objective.id} ${check.skill}`).toBeGreaterThanOrEqual(check.minSolved);
      }
    }
  });
});

describe("items", () => {
  const closed = ITEMS.filter(
    (item): item is Extract<Item, { kind: "multiple_choice" | "predict_output" }> =>
      item.kind === "multiple_choice" || item.kind === "predict_output",
  );

  it("have a prompt in both languages and a known objective", () => {
    for (const item of ITEMS) {
      expectLocalized(item.prompt, item.id);
      expectLocalized(item.title, `${item.id} title`);
      expect(item.title.en.length, `${item.id}: a title is a few words`).toBeLessThanOrEqual(40);
      expect(item.title.en, `${item.id}: the title is not the prompt`).not.toBe(item.prompt.en);
      expect(objectiveIds.has(item.objective), item.id).toBe(true);
    }
  });

  it("closed items have four distinct options and a rationale", () => {
    for (const item of closed) {
      const options = item.options.map((option) => (typeof option === "string" ? option : option.en));
      expect(new Set(options).size, item.id).toBe(4);
      if (item.kind === "multiple_choice") {
        expect(new Set(item.options.map((option) => option.it)).size, item.id).toBe(4);
      }
      expectLocalized(item.rationale, item.id);
    }
  });

  onReal("spread the right answer across positions (at most 40 % in one)", () => {
    const counts = [0, 0, 0, 0];
    for (const item of closed) counts[item.answer] = (counts[item.answer] ?? 0) + 1;
    for (const count of counts) expect(count / closed.length).toBeLessThanOrEqual(0.4);
  });

  it("do not give the key away by length", () => {
    const longest = closed.filter((item) => {
      const lengths = item.options.map((option) => (typeof option === "string" ? option : option.en).length);
      const keyLength = lengths[item.answer] ?? 0;
      return lengths.filter((length) => length >= keyLength).length === 1;
    });
    expect(longest.length / closed.length).toBeLessThanOrEqual(0.4);
  });

  it("code items have named tests, and complete_line templates have exactly one blank", () => {
    for (const item of ITEMS) {
      if (item.kind === "multiple_choice" || item.kind === "predict_output") continue;
      expect(item.tests.length, item.id).toBeGreaterThan(0);
      const names = item.tests.map((test) => test.name);
      expect(new Set(names).size, item.id).toBe(names.length);
      for (const name of names) expect(name, item.id).toMatch(/^[a-z0-9_]+$/);
      expect(
        item.tests.some((test) => !("hidden" in test && test.hidden)),
        `${item.id} shows one test`,
      ).toBe(true);
      if (item.kind === "complete_line") {
        expect(
          item.template.split("\n").filter((line) => line.trim() === BLANK),
          item.id,
        ).toHaveLength(1);
        expect(item.solution, item.id).toBe(item.solution.trim());
      }
    }
  });

  it("fix_bug items plant a known mistake", () => {
    const codes = new Set(MISTAKES.map((mistake) => mistake.code));
    for (const item of ITEMS) if (item.kind === "fix_bug") expect(codes.has(item.mistake), item.id).toBe(true);
    for (const mistake of MISTAKES) expectLocalized(mistake.explanation, mistake.code);
  });

  it("never send hidden tests to the learner", () => {
    for (const item of ITEMS) {
      for (const test of visibleTests(item)) expect("hidden" in test && test.hidden).toBeFalsy();
    }
  });
});

describe("helpers", () => {
  it("py strips the common indentation", () => {
    expect(py`
      if x:
          y = 1
    `).toBe("if x:\n    y = 1");
  });

  it("fillTemplate keeps the blank's indentation", () => {
    expect(fillTemplate("for c in s:\n    ____\nprint(1)", "break")).toBe("for c in s:\n    break\nprint(1)");
  });

  it("normalizeOutput ignores trailing spaces and empty lines only", () => {
    expect(normalizeOutput("a  \r\nb\n\n")).toBe("a\nb");
    expect(normalizeOutput(" a")).toBe(" a");
  });
});
