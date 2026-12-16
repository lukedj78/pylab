import { describe, expect, it } from "vitest";
import {
  AI_EXAM_FORMS,
  AI_MODULES,
  EXAM_FORMS,
  EXAM_ITEMS,
  examForm,
  getExamItem,
  getObjective,
  hasExam,
  ITEMS,
  MISTAKES,
  MODULES,
  PLACEMENT_ITEMS,
  REAL_CONTENT,
} from "../scripts/content-under-test.ts";
import {
  type Band,
  type Construct,
  EXAM_FIXTURE_FORMS,
  EXAM_FIXTURE_PROJECT,
  EXAM_PARTS,
  ITEM_KIND_SKILL,
  type Item,
  type ItemTest,
  itemIdSchema,
  skillSchema,
} from "../src/index.ts";
import { constructsOf, runPython } from "./python.ts";

/**
 * The exam bank: three fixed versions per written exam, apart from the practice and placement items, and the same
 * eval as the other banks (every reference solution passes, every starter or buggy program fails, every predicted
 * output is the real one).
 */

function failures(source: string, tests: readonly ItemTest[], ai?: readonly unknown[]): string[] {
  return tests.flatMap((test) => {
    const result = runPython(source, test.stdin, ai);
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
      // The AI exam's items (#24) carry the module of their objective (out-a2-201), the others their band.
      const segment = item.objective.startsWith("A")
        ? item.objective.split(".")[0]?.toLowerCase()
        : item.band.toLowerCase();
      expect(item.id.split("-")[1], item.id).toBe(segment);
      expect(getObjective(item.objective)?.band, item.id).toBe(item.band);
      expect(getExamItem(item.id)).toBe(item);
    }
  });

  it("gives every written exam three versions that share no item and ask every skill", () => {
    expect(hasExam("P1")).toBe(true);
    expect(hasExam("P2")).toBe(true);
    expect(hasExam("P3")).toBe(true);
    for (const [band, forms] of Object.entries(EXAM_FORMS)) {
      // P4–P5 ask three exercises and a final project (PRD Decisions 4), P1–P3 four exercises.
      const projects = band === "P4" || band === "P5";
      expect(forms?.map((form) => form.version)).toEqual([1, 2, 3]);
      const seen = new Set<string>();
      for (const form of forms ?? []) {
        expect(examForm(form.band, form.version)).toBe(form);
        expect(form.band).toBe(band);
        expect(form.items.read_code.length + form.items.concepts.length, `${band} v${form.version}`).toBe(12);
        expect(form.items.write_code, `${band} v${form.version}`).toHaveLength(projects ? 3 : 4);
        expect(form.items.debug, `${band} v${form.version}`).toHaveLength(2);
        expect(form.project !== undefined, `${band} v${form.version}`).toBe(projects);
        if (form.project !== undefined) {
          const project = getExamItem(form.project);
          expect(project?.kind, form.project).toBe("code_exercise");
          expect(project?.band, form.project).toBe(band);
          expect(seen.has(form.project), form.project).toBe(false);
          seen.add(form.project);
        }
        for (const skill of skillSchema.options) {
          for (const id of form.items[skill]) {
            const item = getExamItem(id);
            expect(item, id).toBeDefined();
            expect(item && ITEM_KIND_SKILL[item.kind], id).toBe(skill);
            expect(item?.band, id).toBe(band);
            // The fake curriculum's versions reuse their items in another order: only the real ones must share none.
            if (REAL_CONTENT) expect(seen.has(id), id).toBe(false);
            seen.add(id);
          }
        }
      }
      if (REAL_CONTENT) {
        const ofBand = EXAM_ITEMS.filter((item) => item.band === band && !item.objective.startsWith("A"));
        expect(seen.size).toBe(ofBand.length);
      }
    }
  });

  it("asks the same areas in the same places in every version, so the versions are comparable", () => {
    // The area of an objective is its middle part: P2.FUN.1 is functions.
    const area = (id: string) => getExamItem(id)?.objective.split(".")[1];
    for (const [band, forms] of Object.entries(EXAM_FORMS)) {
      const [first, ...others] = forms ?? [];
      if (!first) continue;
      // P1's versions were written before this rule (#145) and keep their items: ids are permanent.
      if (band === "P1") continue;
      for (const skill of skillSchema.options) {
        const shape = first.items[skill].map(area);
        for (const form of others)
          expect(form.items[skill].map(area), `${band} v${form.version} ${skill}`).toEqual(shape);
      }
      // Every area of the band's lessons is asked in every version.
      const areas = new Set(
        MODULES.filter((module) => module.band === band).flatMap((module) =>
          module.lessons.flatMap((lesson) => lesson.objectives.map((id) => id.split(".")[1])),
        ),
      );
      for (const form of forms ?? []) {
        expect(new Set(Object.values(form.items).flat().map(area)), `${band} v${form.version}`).toEqual(areas);
      }
    }
  });

  it("splits the exam in three parts that cover the four skills once, then the final project of writing code", () => {
    expect(EXAM_PARTS.map((part) => part.part)).toEqual([1, 2, 3, 4]);
    const items = EXAM_PARTS.filter((part) => !part.project);
    expect(items.flatMap((part) => part.skills).sort()).toEqual([...skillSchema.options].sort());
    expect(EXAM_PARTS.filter((part) => part.project)).toEqual([
      { part: 4, skills: ["write_code"], minutes: 40, project: true },
    ]);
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
      // The fake curriculum's bugs have no hidden test: only the real bank must hide one in every code item.
      if (REAL_CONTENT)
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
    // An item that talks to the simulated model runs with its recorded answers, as in the sandbox.
    it(item.id, () => {
      expect(failures(item.solution, item.tests, item.ai)).toEqual([]);
    });
  }
});

describe("exam starting code fails at least one test", () => {
  for (const item of codeItems) {
    it(item.id, () => {
      const start = item.kind === "fix_bug" ? item.code : item.starter;
      const failed = failures(start, item.tests, item.ai);
      expect(failed.length).toBeGreaterThan(0);
      // A program that talks to the model runs with pylab_ai and its recordings: it fails on what it does, not on an import.
      if (item.ai?.length) expect(failed.join("\n")).not.toContain("ModuleNotFoundError");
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

describe("exam programs use only what the band's lessons teach", () => {
  /** Every construct introduced by the lessons of a band and of the bands before it. */
  const taught = new Map<Band, Set<Construct>>();
  const sofar = new Set<Construct>();
  for (const module of MODULES) {
    for (const lesson of module.lessons) for (const construct of lesson.introduces) sofar.add(construct);
    taught.set(module.band, new Set(sofar));
  }
  const programs: { where: string; band: Band; source: string; required?: readonly Construct[] }[] = [];
  for (const item of EXAM_ITEMS) {
    if (item.kind === "multiple_choice" && item.code === undefined) continue;
    if (item.kind === "multiple_choice" || item.kind === "predict_output") {
      programs.push({ where: item.id, band: item.band, source: item.code ?? "" });
    } else if (item.kind === "fix_bug") {
      programs.push({ where: `${item.id} code`, band: item.band, source: item.code });
      programs.push({ where: `${item.id} solution`, band: item.band, source: item.solution });
    } else if (item.kind === "code_exercise") {
      programs.push({ where: `${item.id} starter`, band: item.band, source: item.starter });
      programs.push({
        where: `${item.id} solution`,
        band: item.band,
        source: item.solution,
        required: item.requires ?? [],
      });
    }
  }
  const found = constructsOf(programs.map((program) => program.source));

  programs.forEach((program, index) => {
    it(program.where, () => {
      const constructs = found[index];
      // Programs that do not parse are planted bugs or starters; their solutions are checked.
      if (constructs === null || constructs === undefined) return;
      const allowed = taught.get(program.band) ?? new Set();
      expect(constructs.filter((construct) => !allowed.has(construct))).toEqual([]);
      for (const construct of program.required ?? []) expect(constructs).toContain(construct);
    });
  });
});

describe("exam exercises need what they require", () => {
  const exercises = EXAM_ITEMS.filter((item) => item.kind === "code_exercise");
  const scans = constructsOf(exercises.flatMap((item) => [item.starter, item.solution]));

  exercises.forEach((item, index) => {
    it(item.id, () => {
      const starter = scans[2 * index] ?? [];
      const solution = scans[2 * index + 1] ?? [];
      // A program that works with files must use the file: requires names open and with (#116).
      if (solution.includes("open")) expect(item.requires ?? []).toEqual(expect.arrayContaining(["open", "with"]));
      // The starter never holds every required construct already, or the requirement would prove nothing.
      if (item.requires && item.requires.length > 0) {
        expect(item.requires.every((construct) => starter.includes(construct))).toBe(false);
      }
    });
  });
});

describe("the stand-in P4 and P5 exams of the e2e tests (#166, #3)", () => {
  it("is outside the bank and the written exams", () => {
    expect(getExamItem(EXAM_FIXTURE_PROJECT.id)).toBeUndefined();
    for (const form of [...(EXAM_FORMS.P4 ?? []), ...(EXAM_FORMS.P5 ?? [])])
      expect(form.project).not.toBe(EXAM_FIXTURE_PROJECT.id);
    expect(itemIdSchema.safeParse(EXAM_FIXTURE_PROJECT.id).success).toBe(true);
  });

  it("ask existing items in parts 1–3 and their own project, with the P4–P5 shape", () => {
    expect(EXAM_FIXTURE_FORMS.map((form) => [form.band, form.version])).toEqual([
      ["P4", 1],
      ["P5", 1],
    ]);
    for (const form of EXAM_FIXTURE_FORMS) {
      expect(form.project).toBe(EXAM_FIXTURE_PROJECT.id);
      expect(form.items.write_code).toHaveLength(3);
      expect(form.items.debug).toHaveLength(2);
      for (const skill of skillSchema.options) {
        for (const id of form.items[skill])
          expect(getExamItem(id) && ITEM_KIND_SKILL[getExamItem(id)?.kind ?? "fix_bug"], id).toBe(skill);
      }
    }
  });

  it("has a project whose solution passes every test and whose starter fails one", () => {
    const project = EXAM_FIXTURE_PROJECT;
    expect(failures(project.solution, project.tests)).toEqual([]);
    expect(failures(project.starter, project.tests).length).toBeGreaterThan(0);
    expect(project.tests.filter((test) => test.hidden).length).toBeGreaterThan(0);
    expect(project.tests[0]?.hidden).toBeUndefined();
  });
});

describe("the final projects of the P4–P5 exams (#2) and of the AI exam (#24)", () => {
  const projects = [...Object.values(EXAM_FORMS).flatMap((forms) => forms ?? []), ...AI_EXAM_FORMS]
    .flatMap((form) => (form.project ? [{ form, item: getExamItem(form.project) }] : []))
    .map(({ form, item }) => {
      if (item?.kind !== "code_exercise") throw new Error(`${form.band} v${form.version}: no project`);
      return { band: form.band, version: form.version, item };
    });

  /** The P4 areas a program uses, from what it is made of (the area ids of the objectives). */
  function areasOf(source: string, constructs: readonly Construct[]): string[] {
    const areas: string[] = [];
    if (constructs.some((c) => c === "yield" || c === "yield_from" || c === "genexp")) areas.push("GEN");
    // A decorator the program writes itself, not one of the library's (@dataclass, @property, @wraps…).
    const library =
      /^(dataclass|contextmanager|wraps|property|staticmethod|classmethod|abstractmethod|cache|lru_cache)$/;
    const decorators = [...source.matchAll(/^ *@(\w+)/gm)].map((match) => match[1] ?? "");
    if (decorators.some((name) => !library.test(name))) areas.push("DEC");
    if (constructs.includes("annotation")) areas.push("TYP");
    if (constructs.includes("with") && /__exit__|@contextmanager/.test(source)) areas.push("CTX");
    if (constructs.includes("async") && constructs.includes("await")) areas.push("ASY");
    return areas;
  }

  it("gives each version of a band's exam its own project", () => {
    for (const band of ["P4", "P5"] as const) {
      if (!hasExam(band)) continue;
      expect(projects.filter((project) => project.band === band).map((project) => project.version)).toEqual([1, 2, 3]);
    }
  });

  it("has comparable projects: 8 to 12 tests each, the same number in a band's versions, the first one shown", () => {
    for (const band of ["P4", "P5"] as const) {
      const sizes = new Set(projects.filter((p) => p.band === band).map((project) => project.item.tests.length));
      expect(sizes.size, band).toBeLessThanOrEqual(1);
    }
    for (const { item } of projects) {
      expect(item.tests.length, item.id).toBeGreaterThanOrEqual(8);
      expect(item.tests.length, item.id).toBeLessThanOrEqual(12);
      expect(item.tests[0]?.hidden, item.id).toBeFalsy();
      expect(
        item.tests.slice(1).every((test) => test.hidden),
        item.id,
      ).toBe(true);
    }
  });

  it("writes each brief as a small specification: input, what to print and an example, in both languages", () => {
    for (const { item } of projects) {
      for (const lang of ["en", "it"] as const) {
        const headings = item.prompt[lang]
          .split("\n\n")
          .flatMap((p) => (p.startsWith("## ") ? [p.split("\n")[0]] : []));
        expect(headings.length, `${item.id} ${lang}`).toBeGreaterThanOrEqual(3);
      }
      expect(item.prompt.en).toContain("## Input");
      expect(item.prompt.en).toContain("## What to print");
      expect(item.prompt.en).toContain("## Example");
    }
  });

  it("asks at least three of the five P4 areas in each P4 reference solution", () => {
    const p4 = projects.filter((project) => project.band === "P4");
    const scans = constructsOf(p4.map((project) => project.item.solution));
    p4.forEach(({ item }, index) => {
      expect(areasOf(item.solution, scans[index] ?? []).length, item.id).toBeGreaterThanOrEqual(3);
    });
  });
});

describe("the AI track's exam (#24)", () => {
  /** The module of an AI objective (A2.LLM.3 is a2) and its area (LLM). */
  const moduleOf = (id: string) => getExamItem(id)?.objective.split(".")[0]?.toLowerCase();
  const areaOf = (id: string) => getExamItem(id)?.objective.split(".")[1];
  const required = AI_MODULES.filter((module) => !module.optional);
  const lessonItems = new Set(
    required.flatMap((module) => module.lessons.flatMap((lesson) => [...lesson.practice, ...lesson.check])),
  );

  it("has three versions with the same shape: 6 + 6 closed items, 3 programs, 2 bugs and a final project", () => {
    // Written once A4's lessons are out (the exam opens after A4); the fake curriculum has none.
    const a4 = required.find((module) => module.id === "a4");
    if (REAL_CONTENT && a4 && a4.lessons.length === a4.plan.lessons.length) expect(AI_EXAM_FORMS).toHaveLength(3);
    if (AI_EXAM_FORMS.length === 0) return;
    expect(AI_EXAM_FORMS.map((form) => form.version)).toEqual([1, 2, 3]);
    for (const form of AI_EXAM_FORMS) {
      const where = `AI v${form.version}`;
      expect(form.band, where).toBe("P3");
      expect(form.items.read_code, where).toHaveLength(6);
      expect(form.items.concepts, where).toHaveLength(6);
      expect(form.items.write_code, where).toHaveLength(3);
      expect(form.items.debug, where).toHaveLength(2);
      expect(form.project, where).toBeDefined();
      for (const skill of skillSchema.options) {
        for (const id of form.items[skill]) {
          const item = getExamItem(id);
          expect(item && ITEM_KIND_SKILL[item.kind], id).toBe(skill);
          // A1–A4 only: A5 is optional and never asked.
          expect(["a1", "a2", "a3", "a4"], id).toContain(moduleOf(id));
        }
      }
    }
  });

  it("repeats no item between versions, and none from the AI lessons", () => {
    const seen = new Set<string>();
    for (const form of AI_EXAM_FORMS) {
      for (const id of [...Object.values(form.items).flat(), form.project ?? ""]) {
        expect(seen.has(id), id).toBe(false);
        expect(lessonItems.has(id), id).toBe(false);
        seen.add(id);
      }
    }
    // Nor the same program under another id.
    const lessonCode = new Set(
      ITEMS.filter((item) => lessonItems.has(item.id)).flatMap((item) =>
        "solution" in item ? [item.solution] : "code" in item && item.code ? [item.code] : [],
      ),
    );
    for (const id of seen) {
      const item = getExamItem(id);
      const code = item && "solution" in item ? item.solution : item && "code" in item ? item.code : undefined;
      if (code) expect(lessonCode.has(code), id).toBe(false);
    }
  });

  it("asks the same areas in the same places in every version, and every area of A1–A4 in each", () => {
    const [first, ...others] = AI_EXAM_FORMS;
    if (!first) return;
    for (const skill of skillSchema.options) {
      const shape = first.items[skill].map(areaOf);
      for (const form of others) expect(form.items[skill].map(areaOf), `AI v${form.version} ${skill}`).toEqual(shape);
    }
    const areas = new Set(required.flatMap((module) => module.objectives.map((id) => id.split(".")[1])));
    for (const form of AI_EXAM_FORMS) {
      expect(new Set(Object.values(form.items).flat().map(areaOf)), `AI v${form.version}`).toEqual(areas);
    }
  });

  it("gives each version a project with 8 to 12 hidden tests that uses at least three of A1–A4", () => {
    /**
     * The AI modules a program draws on, from what it uses: data files (A1), a schema (A2), tools or passages (A3), a
     * step budget together with a log of the steps (A4).
     */
    const modulesOf = (source: string) =>
      [
        /^import (csv|json)/m.test(source) && "A1",
        /schema=/.test(source) && "A2",
        /tools=|passages/.test(source) && "A3",
        /MAX_(CALLS|STEPS)/.test(source) && /^\s*log(\.append\(| = )/m.test(source) && "A4",
      ].filter(Boolean);
    for (const form of AI_EXAM_FORMS) {
      const project = getExamItem(form.project ?? "");
      if (project?.kind !== "code_exercise") throw new Error(`AI v${form.version}: no project`);
      const hidden = project.tests.filter((test) => test.hidden).length;
      expect(hidden, project.id).toBeGreaterThanOrEqual(8);
      expect(hidden, project.id).toBeLessThanOrEqual(12);
      expect(modulesOf(project.solution).length, project.id).toBeGreaterThanOrEqual(3);
      // The real model answers in the exam: the offline eval runs the project on recorded answers.
      expect(project.ai?.length, project.id).toBeGreaterThan(0);
    }
  });
});
