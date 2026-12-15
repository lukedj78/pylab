import { OBJECTIVES } from "@pylab/curriculum";
import { pathForBand, pathHasContent, pathSteps } from "@pylab/paths";
import { describe, expect, it } from "vitest";
import { examReadiness, examReady, nextStep } from "../src/index.ts";

/**
 * The top path (P5_TOP) is the modules of the P5 band, then the P5 exam (#168): the policy treats it like any other
 * band's path. Its lessons are written (#169): four modules, the last one with six lessons.
 */
const done = (lessonId: string) => ({ lessonId, step: 5, completedAt: new Date("2026-12-01T10:00:00Z") });
const p5Objectives = new Set(
  OBJECTIVES.filter((objective) => objective.band === "P5").map((objective) => objective.id),
);
const lessonsOf = (moduleId: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${moduleId}-l${index + 1}`);

describe("the P5 path", () => {
  it("is the one the P5 band leads to, with the P5 modules in order", () => {
    expect(pathForBand("P5")).toBe("P5_TOP");
    expect(pathHasContent("P5_TOP")).toBe(true);
    const ids = pathSteps("P5_TOP").map((step) => step.id);
    expect(ids).toHaveLength(25);
    expect(ids.slice(0, 7)).toEqual([...lessonsOf("p5-m1", 5), "p5-m1-project", "p5-m2-l1"]);
    expect(ids.at(-1)).toBe("p5-m4-project");
  });

  it("at the start: the first P5 lesson, from the concept", () => {
    const next = nextStep("P5_TOP", []);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 0, started: false });
    if (next.kind === "lesson") expect(next.place.step.id).toBe("p5-m1-l1");
    expect(examReady("P5_TOP", [])).toBe(false);
  });

  it("mid-path: resumes the open lesson where it was left", () => {
    const next = nextStep("P5_TOP", [done("p5-m1-l1"), { lessonId: "p5-m1-l2", step: 2, completedAt: null }]);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 2, started: true });
    if (next.kind === "lesson") expect(next.place).toMatchObject({ position: 2 });
  });

  it("at a module's end: its project, then the next module", () => {
    const lessons = lessonsOf("p5-m1", 5).map(done);
    const project = nextStep("P5_TOP", lessons);
    expect(project.kind === "lesson" && project.place.step.id).toBe("p5-m1-project");
    const after = nextStep("P5_TOP", [...lessons, done("p5-m1-project")]);
    expect(after.kind === "lesson" && after.place.step.id).toBe("p5-m2-l1");
    expect(examReadiness("P5_TOP", [...lessons, done("p5-m1-project")], new Set())).toMatchObject({
      modules: { done: 1, total: 4 },
      ready: false,
    });
  });

  it("with every step done, the P5 exam is next and open", () => {
    const all = pathSteps("P5_TOP").map((step) => done(step.id));
    expect(nextStep("P5_TOP", all)).toEqual({ kind: "exam", path: "P5_TOP" });
    expect(examReadiness("P5_TOP", all, p5Objectives)).toEqual({
      objectives: { covered: 21, total: 21 },
      modules: { done: 4, total: 4 },
      ready: true,
    });
    expect(examReadiness("P5_TOP", all, new Set()).objectives).toEqual({ covered: 0, total: 21 });
  });
});
