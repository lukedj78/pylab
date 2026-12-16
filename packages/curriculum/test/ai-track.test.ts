import { readFileSync } from "node:fs";
import { AI_TRACK_BRANCHES_FROM, aiModuleIdSchema } from "@pylab/contracts";
import { describe, expect, it } from "vitest";
import {
  AI_MODULES,
  CONTENT_DATA,
  getItem,
  getObjective,
  MODULES,
  REAL_CONTENT,
} from "../scripts/content-under-test.ts";
import {
  aiModuleEntrySchema,
  buildContent,
  type ContentRow,
  contentRowsOf,
  createCurriculum,
  type Localized,
  moduleEntrySchema,
} from "../src/index.ts";
import { fakeContent } from "../testing/fake.ts";

// The "Python for AI" track (#12, PRD Decisions 8): modules A1–A5 and their objectives, beside the Python ladder.

/** A rule of the real curriculum's exact shape: it holds on the real content only (PYLAB_CONTENT_FILE), not on the fake. */
const onReal = it.runIf(REAL_CONTENT);

/** The module ids of the Python ladder, in path order: the AI track must never move or rename one. */
const PYTHON_MODULE_IDS = [
  ...["p1-m1", "p1-m2", "p1-m3"],
  ...["p2-m1", "p2-m2", "p2-m3", "p2-m4", "p2-m5"],
  ...["p3-m1", "p3-m2", "p3-m3", "p3-m4", "p3-m5"],
  ...["p4-m1", "p4-m2", "p4-m3", "p4-m4", "p4-m5"],
  ...["p5-m1", "p5-m2", "p5-m3", "p5-m4"],
];

/** The words of board N4 and of the home's graph (apps/web/messages, `Landing.levels.a`): the modules say the same. */
const messages = (locale: "en" | "it") =>
  (
    JSON.parse(readFileSync(new URL(`../../../apps/web/messages/${locale}.json`, import.meta.url), "utf8")) as {
      Landing: { levels: { a: Record<string, { name: string; desc: string }> } };
    }
  ).Landing.levels.a;

/** Constructs of bands P4 and P5 (types.ts `Construct`): an AI lesson needs only what P3 taught. */
const LATER_CONSTRUCTS = new Set([
  ...["yield", "genexp", "yield_from", "decorator", "star_args", "annotation", "async", "await"],
  ...["thread", "lock", "queue", "executor", "semaphore", "all_list", "cache_decorator", "property"],
  ...["class_decorator", "attr_hook", "descriptor", "dynamic_class", "init_subclass", "metaclass"],
]);

function expectBothLanguages(text: Localized, where: string): void {
  expect(text.en.trim(), `${where} (en)`).not.toBe("");
  expect(text.it.trim(), `${where} (it)`).not.toBe("");
  expect(text.it, `${where}: Italian must be a translation, not a copy`).not.toBe(text.en);
}

describe("the AI track's modules", () => {
  it("are A1 to A5, in order, with stable ids", () => {
    expect(AI_MODULES.map((module) => module.id)).toEqual(aiModuleIdSchema.options);
  });

  it("are not part of the Python ladder, whose modules stay the same", () => {
    expect(MODULES.every((module) => /^p[1-5]-m\d+$/.test(module.id))).toBe(true);
    expect(CONTENT_DATA.modules.map((module) => module.id)).toEqual(MODULES.map((module) => module.id));
  });

  onReal("leave the Python modules' ids and order as they were", () => {
    expect(MODULES.map((module) => module.id)).toEqual(PYTHON_MODULE_IDS);
  });

  it("branch off at P3: their band is P3, and nothing in them names a P4 or P5 module, objective or construct", () => {
    expect(AI_TRACK_BRANCHES_FROM).toBe("P3");
    for (const module of AI_MODULES) {
      expect(module.band, module.id).toBe("P3");
      expect(JSON.stringify(module), module.id).not.toMatch(/\b(p[45]-m\d|P[45]\.[A-Z]{3})/);
      for (const lesson of module.lessons) {
        for (const construct of lesson.introduces) expect(LATER_CONSTRUCTS.has(construct), lesson.id).toBe(false);
      }
    }
  });

  it("mark A5 optional and only A5: the AI exam needs A1–A4", () => {
    expect(AI_MODULES.filter((module) => module.optional).map((module) => module.id)).toEqual(["a5"]);
    expect(AI_MODULES.filter((module) => !module.optional).map((module) => module.id)).toEqual([
      "a1",
      "a2",
      "a3",
      "a4",
    ]);
  });

  it("have objectives of their own, written in both languages, each checked by items", () => {
    for (const module of AI_MODULES) {
      for (const id of module.objectives) {
        expect(id.startsWith(`${module.id.toUpperCase()}.`), id).toBe(true);
        const objective = getObjective(id);
        expect(objective, id).toBeDefined();
        if (!objective) continue;
        expectBothLanguages(objective.canDo, id);
        expectBothLanguages(objective.focus, id);
        expect(objective.evidence.checks.length, id).toBeGreaterThan(0);
      }
    }
  });

  it("plan lessons and a project that cover every objective", () => {
    for (const module of AI_MODULES) {
      const covered = new Set([...module.plan.lessons, module.plan.project].flatMap((step) => step.objectives));
      expect([...covered].sort(), module.id).toEqual([...module.objectives].sort());
      for (const [index, step] of [...module.plan.lessons, module.plan.project].entries()) {
        expectBothLanguages(step.title, `${module.id} plan ${index + 1}`);
      }
      expectBothLanguages(module.title, module.id);
      expectBothLanguages(module.summary, module.id);
    }
  });

  onReal("have 3 to 6 objectives, 4 to 6 planned lessons and a project each", () => {
    for (const module of AI_MODULES) {
      expect(module.objectives.length, module.id).toBeGreaterThanOrEqual(3);
      expect(module.objectives.length, module.id).toBeLessThanOrEqual(6);
      expect(module.plan.lessons.length, module.id).toBeGreaterThanOrEqual(4);
      expect(module.plan.lessons.length, module.id).toBeLessThanOrEqual(6);
    }
  });

  onReal("publish every planned lesson and the project, each with practice and a check", () => {
    for (const module of AI_MODULES) {
      expect(module.lessons.length, module.id).toBe(module.plan.lessons.length);
      expect(module.project, module.id).not.toBeNull();
      for (const lesson of module.lessons) {
        expect(lesson.practice.length, lesson.id).toBeGreaterThanOrEqual(3);
        expect(lesson.check.length, lesson.id).toBeGreaterThanOrEqual(1);
      }
    }
  });

  onReal("use only the standard library and pylab_ai in every program (no extra Pyodide package)", () => {
    const allowed = new Set(["collections", "csv", "io", "json", "math", "pylab_ai", "statistics", "sys"]);
    for (const module of AI_MODULES) {
      for (const step of module.lessons) {
        for (const id of [...step.practice, ...step.check]) {
          const item = getItem(id);
          if (!item || item.kind === "multiple_choice" || item.kind === "predict_output") continue;
          const code =
            item.kind === "complete_line" ? item.template : item.kind === "fix_bug" ? item.code : item.starter;
          for (const source of [code, item.solution]) {
            for (const match of source.matchAll(/^\s*(?:from|import)\s+([A-Za-z_]+)/gm)) {
              expect(allowed.has(match[1] ?? ""), `${id} imports ${match[1]}`).toBe(true);
            }
          }
        }
      }
    }
  });

  onReal("use the words of board N4 for titles and summaries", () => {
    for (const locale of ["en", "it"] as const) {
      const words = messages(locale);
      for (const module of AI_MODULES) {
        const expected = words[module.id.toUpperCase()];
        expect(module.title[locale], `${module.id} ${locale}`).toBe(expected?.name);
        expect(module.summary[locale], `${module.id} ${locale}`).toBe(expected?.desc);
      }
    }
  });
});

describe("loading AI modules from the database", () => {
  const rows = contentRowsOf(fakeContent());
  const aiRow = rows.find((row) => row.type === "module" && row.id === "a1") as ContentRow;
  const withA1 = (change: (entry: Record<string, unknown>) => Record<string, unknown>) =>
    rows.map((row) => (row === aiRow ? { ...row, public: change(row.public as Record<string, unknown>) } : row));

  it("reads them as `module` entries of band P3, with the same validation as the Python ones", () => {
    expect(aiRow.band).toBe("P3");
    const curriculum = createCurriculum(buildContent(1, rows));
    expect(curriculum.aiModules.map((module) => module.id)).toEqual(["a1", "a2", "a3", "a4", "a5"]);
    expect(curriculum.modules.some((module) => module.id.startsWith("a"))).toBe(false);
    expect(curriculum.getLesson("a1-l1")?.id).toBe("a1-l1");
    expect(curriculum.aiModuleOf("a1-project")?.id).toBe("a1");
    expect(curriculum.aiModuleOf("p1-m1-l1")).toBeUndefined();
    // The Python path never reaches the AI track.
    expect(curriculum.pathSteps().some((step) => step.id.startsWith("a"))).toBe(false);
    expect(curriculum.nextStep(curriculum.pathSteps().at(-1)?.id ?? "")).toBeUndefined();
  });

  it("refuses a module without one of the two languages", () => {
    const broken = withA1((entry) => ({ ...entry, title: { en: "Working with data" } }));
    expect(() => buildContent(1, broken)).toThrow(/module a1/);
  });

  it("refuses an objective of another module, one no planned lesson covers, and a missing objective", () => {
    expect(() =>
      buildContent(
        1,
        withA1((e) => ({ ...e, objectives: ["A1.DAT.1", "A1.DAT.2", "A2.LLM.1"] })),
      ),
    ).toThrow(/module a1/);
    const foreign = aiModuleEntrySchema.safeParse({
      ...(aiRow.public as object),
      objectives: ["A1.DAT.1", "A1.DAT.2", "A2.LLM.1"],
    });
    expect(foreign.error?.issues.map((issue) => issue.message)).toContain("objective A2.LLM.1 is not of a1");
    expect(
      aiModuleEntrySchema.safeParse({ ...(aiRow.public as object), objectives: ["A1.DAT.1", "A1.DAT.2", "A1.DAT.3"] })
        .success,
    ).toBe(false);
    const extra = withA1((e) => ({
      ...e,
      objectives: ["A1.DAT.1", "A1.DAT.2", "A1.DAT.9"],
      plan: { ...(e.plan as object), project: { title: { en: "P", it: "Pr" }, objectives: ["A1.DAT.9"] } },
    }));
    expect(() => buildContent(1, extra)).toThrow(/no objective A1\.DAT\.9/);
  });

  it("refuses an objective listed twice or of another area, and a Python module that claims an AI lesson", () => {
    const twice = { ...(aiRow.public as object), objectives: ["A1.DAT.1", "A1.DAT.1", "A1.DAT.2"] };
    expect(aiModuleEntrySchema.safeParse(twice).success).toBe(false);
    const area = { ...(aiRow.public as object), objectives: ["A1.DAT.1", "A1.LLM.2"] };
    expect(aiModuleEntrySchema.safeParse(area).success).toBe(false);
    const python = rows.find((row) => row.id === "p3-m1") as ContentRow;
    expect(
      moduleEntrySchema.safeParse({ ...(python.public as object), lessons: ["p3-m1-l1", "a1-l1"] }).error?.issues[0]
        ?.message,
    ).toBe("lesson a1-l1 is not of p3-m1");
  });

  it("refuses lessons out of order, more lessons than planned, and a project with another id", () => {
    expect(aiModuleEntrySchema.safeParse({ ...(aiRow.public as object), lessons: ["a1-l2", "a1-l1"] }).success).toBe(
      false,
    );
    expect(
      aiModuleEntrySchema.safeParse({ ...(aiRow.public as object), lessons: ["a1-l1", "a1-l2", "a1-l3"] }).success,
    ).toBe(false);
    expect(aiModuleEntrySchema.safeParse({ ...(aiRow.public as object), project: "a2-project" }).success).toBe(false);
    // The project comes last: never before every planned lesson is out.
    expect(aiModuleEntrySchema.safeParse({ ...(aiRow.public as object), lessons: ["a1-l1"] }).success).toBe(false);
  });

  it("accepts a module in preparation: planned, with no lesson and no project yet", () => {
    const a3 = rows.find((row) => row.id === "a3");
    expect(a3?.public).toMatchObject({ lessons: [], project: null });
    expect(createCurriculum(buildContent(1, rows)).aiModules[2]?.lessons).toEqual([]);
  });

  it("refuses a band other than the one the track branches from", () => {
    const broken = rows.map((row) =>
      row === aiRow ? { ...row, band: "P4" as const, public: { ...(row.public as object), band: "P4" } } : row,
    );
    expect(() => buildContent(1, broken)).toThrow(/module a1/);
  });
});
