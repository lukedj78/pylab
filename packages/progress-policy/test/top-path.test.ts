import type { Module } from "@pylab/curriculum";
import { fakeCurriculum } from "@pylab/curriculum/testing";
import { pathForBand, pathHasContent, pathSteps } from "@pylab/paths";
import { describe, expect, it } from "vitest";
import { examReadiness, examReady, nextStep } from "../src/index.ts";

/**
 * The top path (P5_TOP) is the modules of the P5 band, then the P5 exam. Its lessons are written in a later lot, so
 * this test gives the curriculum two synthetic P5 modules: the policy must treat them like any other band's.
 */
const text = (value: string) => ({ en: value, it: value });
const lesson = (id: string, objective: string) => ({
  id,
  title: text(id),
  minutes: 10,
  objectives: [objective],
  introduces: [],
  discover: { text: text(id), example: { code: "print(1)", output: "1" } },
  practice: [`${id}-a`, `${id}-b`, `${id}-c`],
  check: [`${id}-d`],
  remember: text(id),
});
const module = (id: string, objective: string): Module =>
  ({
    id,
    band: "P5",
    title: text(id),
    summary: text(id),
    lessons: [lesson(`${id}-l1`, objective), lesson(`${id}-l2`, objective)],
    project: {
      id: `${id}-project`,
      title: text(id),
      minutes: 20,
      objectives: [objective],
      brief: text(id),
      item: `${id}-item`,
      remember: text(id),
    },
  }) as unknown as Module;
const base = fakeCurriculum();
const curriculum = { ...base, modules: [...base.modules, module("p5-m1", "P5.a"), module("p5-m2", "P5.b")] };

const done = (lessonId: string) => ({ lessonId, step: 5, completedAt: new Date("2026-12-01T10:00:00Z") });

describe("the P5 path", () => {
  it("is the one the P5 band leads to, with the P5 modules in order", () => {
    expect(pathForBand("P5")).toBe("P5_TOP");
    expect(pathHasContent(curriculum, "P5_TOP")).toBe(true);
    expect(pathSteps(curriculum, "P5_TOP").map((step) => step.id)).toEqual([
      "p5-m1-l1",
      "p5-m1-l2",
      "p5-m1-project",
      "p5-m2-l1",
      "p5-m2-l2",
      "p5-m2-project",
    ]);
  });

  it("at the start: the first P5 lesson, from the concept", () => {
    const next = nextStep(curriculum, "P5_TOP", []);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 0, started: false });
    if (next.kind === "lesson") expect(next.place.step.id).toBe("p5-m1-l1");
    expect(examReady(curriculum, "P5_TOP", [])).toBe(false);
  });

  it("mid-path: resumes the open lesson where it was left", () => {
    const next = nextStep(curriculum, "P5_TOP", [
      done("p5-m1-l1"),
      { lessonId: "p5-m1-l2", step: 2, completedAt: null },
    ]);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 2, started: true });
    if (next.kind === "lesson") expect(next.place).toMatchObject({ position: 2 });
  });

  it("at a module's end: its project, then the next module", () => {
    const lessons = [done("p5-m1-l1"), done("p5-m1-l2")];
    const project = nextStep(curriculum, "P5_TOP", lessons);
    expect(project.kind === "lesson" && project.place.step.id).toBe("p5-m1-project");
    const after = nextStep(curriculum, "P5_TOP", [...lessons, done("p5-m1-project")]);
    expect(after.kind === "lesson" && after.place.step.id).toBe("p5-m2-l1");
    expect(examReadiness(curriculum, "P5_TOP", [...lessons, done("p5-m1-project")], new Set())).toMatchObject({
      modules: { done: 1, total: 2 },
      ready: false,
    });
  });

  it("with every step done, the P5 exam is next and open", () => {
    const all = pathSteps(curriculum, "P5_TOP").map((step) => done(step.id));
    expect(nextStep(curriculum, "P5_TOP", all)).toEqual({ kind: "exam", path: "P5_TOP" });
    // Every objective of the path verified by server-graded attempts (#174).
    const verified = new Set(pathSteps(curriculum, "P5_TOP").flatMap((step) => step.objectives));
    expect(examReadiness(curriculum, "P5_TOP", all, verified)).toEqual({
      objectives: { covered: 2, total: 2 },
      modules: { done: 2, total: 2 },
      ready: true,
    });
  });
});
