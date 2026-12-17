import { describe, expect, it } from "vitest";
import { AI_STEPS, getItem, ITEMS, MODULES, pathSteps } from "../scripts/content-under-test.ts";
import { BLANK, type Construct, fillTemplate, type Item, type ItemTest } from "../src/index.ts";
import { constructsOf, runPython } from "./python.ts";

/**
 * The eval of the item bank: every reference solution is run against its tests, every predicted output and every
 * lesson example is checked by running the code. Same rules as the sandbox (test/python.ts).
 */

function failures(source: string, tests: readonly ItemTest[]): string[] {
  return tests.flatMap((test) => {
    const result = runPython(source, test.stdin);
    if (result.error !== null) return [`${test.name}: ${result.error}`];
    return result.stdout === test.stdout ? [] : [`${test.name}: printed ${JSON.stringify(result.stdout)}`];
  });
}

/** The program that must pass the tests: the reference solution. */
function referenceProgram(item: Exclude<Item, { kind: "multiple_choice" | "predict_output" }>): string {
  return item.kind === "complete_line" ? fillTemplate(item.template, item.solution) : item.solution;
}

describe("reference solutions pass every test", () => {
  for (const item of ITEMS) {
    if (item.kind === "multiple_choice" || item.kind === "predict_output") continue;
    // An item that talks to the simulated model needs its recordings: `pnpm items:eval` runs it with them, on both runners.
    if (item.ai?.length) continue;
    it(item.id, () => {
      expect(failures(referenceProgram(item), item.tests)).toEqual([]);
    });
  }
});

describe("the starting code fails at least one test", () => {
  for (const item of ITEMS) {
    if (item.kind === "multiple_choice" || item.kind === "predict_output") continue;
    it(item.id, () => {
      const start =
        item.kind === "complete_line"
          ? fillTemplate(item.template, "pass")
          : item.kind === "fix_bug"
            ? item.code
            : item.starter;
      expect(failures(start, item.tests).length).toBeGreaterThan(0);
    });
  }
});

describe("fix_bug items need a small fix", () => {
  for (const item of ITEMS) {
    if (item.kind !== "fix_bug") continue;
    it(item.id, () => {
      const buggy = item.code.split("\n");
      const fixed = item.solution.split("\n");
      const length = Math.max(buggy.length, fixed.length);
      let changed = 0;
      for (let i = 0; i < length; i++) if (buggy[i] !== fixed[i]) changed++;
      // Moving one line (a reset inside a loop, a wrong branch order) changes at most four lines.
      expect(changed).toBeGreaterThan(0);
      expect(changed).toBeLessThanOrEqual(4);
    });
  }
});

describe("predicted outputs match the real output", () => {
  for (const item of ITEMS) {
    if (item.kind !== "predict_output") continue;
    it(item.id, () => {
      const result = runPython(item.code, item.stdin);
      expect(result.timedOut).toBe(false);
      expect(item.options[item.answer]).toBe(result.stdout);
      expect(item.options.filter((option) => option === result.stdout)).toHaveLength(1);
    });
  }
});

describe("lesson examples print what the lesson says", () => {
  for (const lesson of MODULES.flatMap((module) => module.lessons)) {
    it(lesson.id, () => {
      const { code, stdin, stdout, error } = lesson.discover.example;
      const result = runPython(code, stdin);
      expect(result.stdout).toBe(stdout);
      expect(result.error).toBe(error ?? null);
    });
  }
});

describe("the path is linear: nothing is used before its lesson introduces it", () => {
  /** Every program an item shows or expects, in path order, with the constructs introduced so far. */
  const programs: {
    where: string;
    source: string;
    allowed: ReadonlySet<Construct>;
    required?: readonly Construct[];
  }[] = [];
  const introduced = new Set<Construct>();
  // The AI track branches off after P3: its programs may use what P1–P3 introduced, never a P4 or P5 construct.
  const throughP3 = new Set(
    MODULES.filter((module) => ["P1", "P2", "P3"].includes(module.band)).flatMap((module) => module.lessons),
  );
  const aiIntroduced = new Set<Construct>();
  const steps = [...pathSteps().map((step) => ({ step, ai: false })), ...AI_STEPS.map((step) => ({ step, ai: true }))];
  for (const { step, ai } of steps) {
    if (!ai && "discover" in step && throughP3.has(step)) {
      for (const construct of step.introduces) aiIntroduced.add(construct);
    }
    const into = ai ? aiIntroduced : introduced;
    if ("discover" in step) for (const construct of step.introduces) into.add(construct);
    const allowed = new Set(into);
    if ("discover" in step) programs.push({ where: `${step.id} example`, source: step.discover.example.code, allowed });
    const ids = "discover" in step ? [...step.practice, ...step.check] : [step.item];
    for (const id of ids) {
      const item = getItem(id);
      if (item === undefined || item.kind === "multiple_choice") continue;
      if (item.kind === "predict_output") programs.push({ where: id, source: item.code, allowed });
      else if (item.kind === "fix_bug") {
        programs.push({ where: `${id} code`, source: item.code, allowed });
        programs.push({ where: `${id} solution`, source: item.solution, allowed });
      } else if (item.kind === "complete_line") {
        programs.push({ where: id, source: fillTemplate(item.template, item.solution), allowed });
        expect(item.template).toContain(BLANK);
      } else {
        programs.push({ where: `${id} starter`, source: item.starter, allowed });
        programs.push({ where: `${id} solution`, source: item.solution, allowed, required: item.requires ?? [] });
      }
    }
  }
  const found = constructsOf(programs.map((program) => program.source));

  it("introduces every construct exactly once", () => {
    const all = MODULES.flatMap((module) => module.lessons.flatMap((lesson) => lesson.introduces));
    expect(new Set(all).size).toBe(all.length);
  });

  programs.forEach((program, index) => {
    it(program.where, () => {
      const constructs = found[index];
      // Programs that do not parse are the planted bugs; their solutions are checked.
      if (constructs === null || constructs === undefined) return;
      expect(constructs.filter((construct) => !program.allowed.has(construct))).toEqual([]);
      for (const construct of program.required ?? []) expect(constructs).toContain(construct);
    });
  });
});

describe("requires has teeth: the starter does not already use every required construct", () => {
  // The sandbox fails a learner's program that misses a required construct. If the starter already had them all, a
  // program that keeps the starter and prints the expected output would pass without doing the exercise.
  const exercises = ITEMS.filter(
    (item): item is Extract<Item, { kind: "code_exercise" }> =>
      item.kind === "code_exercise" && (item.requires ?? []).length > 0,
  );
  const found = constructsOf(exercises.map((item) => item.starter));
  exercises.forEach((item, index) => {
    it(item.id, () => {
      const starter = found[index] ?? [];
      expect((item.requires ?? []).filter((construct) => !starter.includes(construct)).length).toBeGreaterThan(0);
    });
  });
});
