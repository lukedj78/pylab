import { MODULES } from "@pylab/curriculum";
import { afterEach, describe, expect, it, vi } from "vitest";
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

describe("paths from the curriculum", () => {
  it("one path per band, the last one from the top band", () => {
    expect(pathForBand("P1")).toBe("P1_P2");
    expect(pathForBand("P4")).toBe("P4_P5");
    expect(pathForBand("P5")).toBe("P5_TOP");
    expect(PATHS).toEqual(["P1_P2", "P2_P3", "P3_P4", "P4_P5", "P5_TOP"]);
  });

  it("P3→P4 is the five P3 modules in order", () => {
    expect(pathModules("P3_P4").map((m) => m.id)).toEqual(["p3-m1", "p3-m2", "p3-m3", "p3-m4", "p3-m5"]);
    expect(pathSteps("P3_P4")[0]?.id).toBe("p3-m1-l1");
    expect(pathOfStep("p3-m4-l2")).toBe("P3_P4");
    expect(nearestPathWithContent("P3_P4")).toBe("P3_P4");
    expect(nearestPathWithContent("P1_P2")).toBe("P1_P2");
  });

  it("P4→P5 is the five P4 modules in order, so a P4 or P5 estimate starts there", () => {
    expect(pathModules("P4_P5").map((m) => m.id)).toEqual(["p4-m1", "p4-m2", "p4-m3", "p4-m4", "p4-m5"]);
    expect(pathSteps("P4_P5")[0]?.id).toBe("p4-m1-l1");
    expect(pathSteps("P4_P5").at(-1)?.id).toBe("p4-m5-project");
    expect(pathOfStep("p4-m3-l2")).toBe("P4_P5");
    expect(nearestPathWithContent("P4_P5")).toBe("P4_P5");
  });

  it("P5 is the four P5 modules in order: the path that closes the scale starts at the first concurrency lesson", () => {
    expect(pathModules("P5_TOP").map((m) => m.id)).toEqual(["p5-m1", "p5-m2", "p5-m3", "p5-m4"]);
    expect(pathSteps("P5_TOP")[0]?.id).toBe("p5-m1-l1");
    expect(pathSteps("P5_TOP").at(-1)?.id).toBe("p5-m4-project");
    expect(pathOfStep("p5-m3-l2")).toBe("P5_TOP");
    expect(pathHasContent("P5_TOP")).toBe(true);
    expect(nearestPathWithContent("P5_TOP")).toBe("P5_TOP");
  });

  it("P1→P2 is the P1 modules in order, each lessons then project", () => {
    const modules = pathModules("P1_P2");
    expect(modules.map((m) => m.id)).toEqual(MODULES.filter((m) => m.band === "P1").map((m) => m.id));
    const first = modules[0];
    if (!first) throw new Error("no module");
    const steps = moduleSteps(first);
    expect(isProject(steps.at(-1) as never)).toBe(true);
    expect(steps.slice(0, -1).every((s) => !isProject(s))).toBe(true);
    expect(pathSteps("P1_P2")[0]?.id).toBe("p1-m1-l1");
    expect(pathHasContent("P1_P2")).toBe(true);
    expect(pathHasContent("P3_P4")).toBe(true);
    expect(pathHasContent("P4_P5")).toBe(true);
  });

  it("places a step on its path", () => {
    expect(placeOf("P1_P2", "p1-m2-l3")).toMatchObject({ moduleIndex: 1, position: 3 });
    expect(placeOf("P1_P2", "p1-m1-project")?.position).toBe(placeOf("P1_P2", "p1-m1-project")?.of);
    expect(placeOf("P1_P2", "nope")).toBeNull();
    expect(pathOfStep("p1-m3-l1")).toBe("P1_P2");
    expect(pathOfStep("nope")).toBeNull();
  });
});

describe("the path map", () => {
  it("at the start: the first lesson is current, everything else upcoming", () => {
    const map = pathMap("P1_P2", new Set());
    expect(map.current?.step.id).toBe("p1-m1-l1");
    expect(map.done).toBe(0);
    expect(map.modules.map((m) => m.status)).toEqual(["current", "upcoming", "upcoming"]);
  });

  it("mid-module: done lessons, today's, then the next ones", () => {
    const map = pathMap("P1_P2", new Set(["p1-m1-l1", "p1-m1-l2"]));
    const first = map.modules[0];
    expect(first?.steps.map((s) => s.status).slice(0, 4)).toEqual(["done", "done", "current", "upcoming"]);
    expect(first?.done).toBe(2);
    expect(map.current).toMatchObject({ position: 3 });
  });

  it("at a module's end: the next module becomes current", () => {
    const m1 = pathModules("P1_P2")[0];
    if (!m1) throw new Error("no module");
    const map = pathMap("P1_P2", new Set(moduleSteps(m1).map((s) => s.id)));
    expect(map.modules.map((m) => m.status)).toEqual(["done", "current", "upcoming"]);
    expect(map.current?.step.id).toBe("p1-m2-l1");
  });

  it("everything done: no current step, ready for the exam", () => {
    const map = pathMap("P1_P2", new Set(pathSteps("P1_P2").map((s) => s.id)));
    expect(map.current).toBeNull();
    expect(map.done).toBe(map.total);
    expect(map.modules.every((m) => m.status === "done")).toBe(true);
  });

  it("starts at the first step of P4→P5 with nothing done", () => {
    expect(pathMap("P4_P5", new Set())).toMatchObject({ current: { step: { id: "p4-m1-l1" } }, done: 0, total: 25 });
  });
});

describe("lesson pages", () => {
  it("concept, three exercises, then the check", () => {
    const step = pathSteps("P1_P2")[0];
    if (!step) throw new Error("no step");
    const pages = lessonPages(step);
    expect(pages[0]).toEqual({ kind: "concept" });
    expect(pages.slice(1, 4).map((p) => p.kind === "item" && p.phase)).toEqual(["practice", "practice", "practice"]);
    expect(pages[4]).toMatchObject({ kind: "item", phase: "check", number: 1 });
  });

  it("a project: the brief, then its exercise", () => {
    const project = pathSteps("P1_P2").find(isProject);
    if (!project) throw new Error("no project");
    expect(lessonPages(project)).toEqual([
      { kind: "concept" },
      { kind: "item", phase: "project", itemId: project.item, number: 1 },
    ]);
  });
});

describe("a band that is not written yet", () => {
  afterEach(() => {
    vi.doUnmock("@pylab/curriculum");
    vi.resetModules();
  });

  it("has no modules, no current step, and a learner starts on the nearest path with lessons", async () => {
    vi.resetModules();
    vi.doMock("@pylab/curriculum", async (importOriginal) => {
      const original = await importOriginal<typeof import("@pylab/curriculum")>();
      return { ...original, MODULES: original.MODULES.filter((module) => module.band !== "P4") };
    });
    const paths = await import("../src/index.ts");
    expect(paths.pathHasContent("P4_P5")).toBe(false);
    expect(paths.pathMap("P4_P5", new Set())).toMatchObject({ modules: [], current: null, total: 0 });
    expect(paths.nearestPathWithContent("P4_P5")).toBe("P3_P4");
  });
});
