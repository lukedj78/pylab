import { fakeCurriculum } from "@pylab/curriculum/testing";
import { describe, expect, it } from "vitest";
import {
  isProject,
  lessonPages,
  moduleSteps,
  nearestPathWithContent,
  PATHS,
  pathForBand,
  pathHasContent,
  pathMap,
  pathModules,
  pathOfStep,
  pathSteps,
  placeOf,
} from "../src/index.ts";

// The curriculum under test is the fake one: P1 has two modules, P2 and P3 one each, P4 and P5 none yet.
const curriculum = fakeCurriculum();

describe("paths from the curriculum", () => {
  it("one path per band, the last one from the top band", () => {
    expect(pathForBand("P1")).toBe("P1_P2");
    expect(pathForBand("P4")).toBe("P4_P5");
    expect(pathForBand("P5")).toBe("P5_TOP");
    expect(PATHS).toEqual(["P1_P2", "P2_P3", "P3_P4", "P4_P5", "P5_TOP"]);
  });

  it("P3→P4 is the P3 modules in order, so a P4 or P5 estimate starts there", () => {
    expect(pathModules(curriculum, "P3_P4").map((m) => m.id)).toEqual(["p3-m1"]);
    expect(pathSteps(curriculum, "P3_P4")[0]?.id).toBe("p3-m1-l1");
    expect(pathOfStep(curriculum, "p3-m1-l1")).toBe("P3_P4");
    expect(nearestPathWithContent(curriculum, "P3_P4")).toBe("P3_P4");
    expect(nearestPathWithContent(curriculum, "P4_P5")).toBe("P3_P4");
    expect(nearestPathWithContent(curriculum, "P1_P2")).toBe("P1_P2");
  });

  it("P1→P2 is the P1 modules in order, each lessons then project", () => {
    const modules = pathModules(curriculum, "P1_P2");
    expect(modules.map((m) => m.id)).toEqual(curriculum.modules.filter((m) => m.band === "P1").map((m) => m.id));
    const first = modules[0];
    if (!first) throw new Error("no module");
    const steps = moduleSteps(first);
    expect(isProject(steps.at(-1) as never)).toBe(true);
    expect(steps.slice(0, -1).every((s) => !isProject(s))).toBe(true);
    expect(pathSteps(curriculum, "P1_P2")[0]?.id).toBe("p1-m1-l1");
    expect(pathHasContent(curriculum, "P1_P2")).toBe(true);
    expect(pathHasContent(curriculum, "P3_P4")).toBe(true);
    expect(pathHasContent(curriculum, "P4_P5")).toBe(false);
  });

  it("places a step on its path", () => {
    expect(placeOf(curriculum, "P1_P2", "p1-m2-l2")).toMatchObject({ moduleIndex: 1, position: 2, of: 3 });
    expect(placeOf(curriculum, "P1_P2", "p1-m1-project")?.position).toBe(
      placeOf(curriculum, "P1_P2", "p1-m1-project")?.of,
    );
    expect(placeOf(curriculum, "P1_P2", "nope")).toBeNull();
    expect(pathOfStep(curriculum, "p2-m1-l1")).toBe("P2_P3");
    expect(pathOfStep(curriculum, "nope")).toBeNull();
  });
});

describe("the path map", () => {
  it("at the start: the first lesson is current, everything else upcoming", () => {
    const map = pathMap(curriculum, "P1_P2", new Set());
    expect(map.current?.step.id).toBe("p1-m1-l1");
    expect(map.done).toBe(0);
    expect(map.modules.map((m) => m.status)).toEqual(["current", "upcoming"]);
  });

  it("mid-module: done lessons, today's, then the next ones", () => {
    const map = pathMap(curriculum, "P1_P2", new Set(["p1-m1-l1", "p1-m1-l2"]));
    const first = map.modules[0];
    expect(first?.steps.map((s) => s.status).slice(0, 4)).toEqual(["done", "done", "current", "upcoming"]);
    expect(first?.done).toBe(2);
    expect(map.current).toMatchObject({ position: 3 });
  });

  it("at a module's end: the next module becomes current", () => {
    const m1 = pathModules(curriculum, "P1_P2")[0];
    if (!m1) throw new Error("no module");
    const map = pathMap(curriculum, "P1_P2", new Set(moduleSteps(m1).map((s) => s.id)));
    expect(map.modules.map((m) => m.status)).toEqual(["done", "current"]);
    expect(map.current?.step.id).toBe("p1-m2-l1");
  });

  it("everything done: no current step, ready for the exam", () => {
    const map = pathMap(curriculum, "P1_P2", new Set(pathSteps(curriculum, "P1_P2").map((s) => s.id)));
    expect(map.current).toBeNull();
    expect(map.done).toBe(map.total);
    expect(map.modules.every((m) => m.status === "done")).toBe(true);
  });

  it("an empty path has no modules and no current step", () => {
    expect(pathMap(curriculum, "P4_P5", new Set())).toMatchObject({ modules: [], current: null, total: 0 });
  });
});

describe("lesson pages", () => {
  it("concept, three exercises, then the check", () => {
    const step = pathSteps(curriculum, "P1_P2")[0];
    if (!step) throw new Error("no step");
    const pages = lessonPages(step);
    expect(pages[0]).toEqual({ kind: "concept" });
    expect(pages.slice(1, 4).map((p) => p.kind === "item" && p.phase)).toEqual(["practice", "practice", "practice"]);
    expect(pages.at(-1)).toMatchObject({ kind: "item", phase: "check", number: 1 });
  });

  it("a project: the brief, then its exercise", () => {
    const project = pathSteps(curriculum, "P1_P2").find(isProject);
    if (!project) throw new Error("no project");
    expect(lessonPages(project)).toEqual([
      { kind: "concept" },
      { kind: "item", phase: "project", itemId: project.item, number: 1 },
    ]);
  });
});
