import type { AiModule, Lesson, ModuleProject } from "@pylab/curriculum";
import { fakeCurriculum } from "@pylab/curriculum/testing";
import { aiModuleSteps, aiPlaceOf, aiTrackMap, pathOfStep } from "@pylab/paths";
import { describe, expect, it } from "vitest";
import { aiNextStep, aiTrackState, canOpenAiTrack, type LessonRecord, nextStep } from "../src/index.ts";

// The fake curriculum: A1 has two lessons and a project (all its plan), A2–A4 one lesson and a project each, A5 is
// planned only and optional. `waiting` keeps A1 only, the rest in preparation.
const curriculum = fakeCurriculum();
const inPreparation = (module: AiModule): AiModule => ({ ...module, lessons: [], project: null });
const waiting = {
  ...curriculum,
  aiModules: curriculum.aiModules.map((module) => (module.id === "a1" ? module : inPreparation(module))),
};

const done = (lessonId: string): LessonRecord => ({ lessonId, step: 9, completedAt: new Date("2026-12-01T10:00:00Z") });
const open = (lessonId: string, step: number): LessonRecord => ({ lessonId, step, completedAt: null });

/** The fake A1 written again under another id, so a test can have A1–A5 all published. */
function published(id: AiModule["id"], optional = false): AiModule {
  const a1 = curriculum.aiModules[0] as AiModule;
  const rename = <T extends Lesson | ModuleProject>(step: T): T => ({ ...step, id: step.id.replace("a1-", `${id}-`) });
  return { ...a1, id, optional, lessons: a1.lessons.map(rename), project: a1.project ? rename(a1.project) : null };
}
const full = { aiModules: [published("a1"), published("a2"), published("a3"), published("a4"), published("a5", true)] };
const allSteps = (track: { aiModules: readonly AiModule[] }, ids: readonly string[]) =>
  track.aiModules.filter((m) => ids.includes(m.id)).flatMap((m) => aiModuleSteps(m).map((step) => done(step.id)));

describe("the AI track opens after the P3 exam", () => {
  it("opens with P3's exam passed (P4 earned), or a higher one (P5 earned)", () => {
    expect(canOpenAiTrack("P4")).toBe(true);
    expect(canOpenAiTrack("P5")).toBe(true);
  });

  it("stays closed while P3 is in progress, after a partial promotion, and with a band only estimated", () => {
    // The P2 exam earns P3: the learner is now on P3, the exam that opens the track is still ahead.
    expect(canOpenAiTrack("P3")).toBe(false);
    // A partial promotion earns no band, and the placement test never writes the earned band: nothing earned.
    expect(canOpenAiTrack(null)).toBe(false);
    expect(canOpenAiTrack(undefined)).toBe(false);
    expect(canOpenAiTrack("P1")).toBe(false);
  });

  it("says what is missing while closed: P3's modules left and the P3 exam", () => {
    expect(aiTrackState(curriculum, "P3", [])).toEqual({
      kind: "closed",
      missing: { modules: { done: 0, total: 1 }, exam: true },
    });
    const p3Done = [done("p3-m1-l1"), done("p3-m1-project")];
    expect(aiTrackState(curriculum, null, p3Done)).toEqual({
      kind: "closed",
      missing: { modules: { done: 1, total: 1 }, exam: true },
    });
  });
});

describe("the next step on the AI track", () => {
  it("starts at A1's first lesson, from the concept", () => {
    const next = aiNextStep(curriculum, []);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 0, started: false });
    expect(next.kind === "lesson" && next.place.step.id).toBe("a1-l1");
    expect(next.kind === "lesson" && [next.place.position, next.place.of]).toEqual([1, 3]);
  });

  it("goes lesson after lesson, and resumes an open lesson where it was left", () => {
    const next = aiNextStep(curriculum, [done("a1-l1"), open("a1-l2", 2)]);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 2, started: true });
    expect(next.kind === "lesson" && next.place.step.id).toBe("a1-l2");
  });

  it("waits when the next module is in preparation: nothing after it is current", () => {
    const a1 = aiModuleSteps(curriculum.aiModules[0] as AiModule).map((step) => done(step.id));
    expect(aiNextStep(waiting, a1)).toEqual({ kind: "waiting" });
    const map = aiTrackMap(waiting, new Set(a1.map((record) => record.lessonId)));
    expect(map.modules.map((entry) => entry.status)).toEqual([
      "done",
      "preparing",
      "preparing",
      "preparing",
      "preparing",
    ]);
    expect(map.examOpen).toBe(false);
  });

  it("opens the exam after A4: A5 can be skipped, and stays open to do", () => {
    const required = allSteps(full, ["a1", "a2", "a3", "a4"]);
    expect(aiNextStep(full, required)).toEqual({ kind: "exam" });
    const map = aiTrackMap(full, new Set(required.map((record) => record.lessonId)));
    expect(map.examOpen).toBe(true);
    expect(map.allDone).toBe(false);
    expect(map.current?.module.id).toBe("a5");
    expect(aiNextStep(full, allSteps(full, ["a1", "a2", "a3", "a4", "a5"]))).toEqual({ kind: "exam" });
  });

  it("does not open the exam with A5 done and A4 not", () => {
    const records = allSteps(full, ["a1", "a2", "a3", "a5"]);
    const next = aiNextStep(full, records);
    expect(next.kind === "lesson" && next.place.module.id).toBe("a4");
    expect(aiTrackMap(full, new Set(records.map((record) => record.lessonId))).examOpen).toBe(false);
  });

  it("counts a module only once every planned step is out and done", () => {
    const partial = {
      aiModules: [{ ...published("a1"), lessons: [published("a1").lessons[0] as Lesson], project: null }],
    };
    const map = aiTrackMap(partial, new Set(["a1-l1"]));
    expect(map.modules[0]).toMatchObject({ status: "current", done: 1, of: 3 });
    expect(map.current).toBeNull();
    expect(aiNextStep(partial, [done("a1-l1")])).toEqual({ kind: "waiting" });
  });

  it("tells the place of an AI step: 'lesson 2 of 3' counts the planned steps", () => {
    expect(aiPlaceOf(curriculum, "a1-l2")).toMatchObject({ position: 2, of: 3, moduleIndex: 0 });
    expect(aiPlaceOf(curriculum, "p1-m1-l1")).toBeNull();
  });

  it("is open with the map and the next step, and completed only with the AI exam passed", () => {
    expect(aiTrackState(curriculum, "P4", [])).toMatchObject({ kind: "open", next: { kind: "lesson" } });
    const required = allSteps(full, ["a1", "a2", "a3", "a4"]);
    const fullCurriculum = { ...curriculum, aiModules: full.aiModules };
    expect(aiTrackState(fullCurriculum, "P4", required).kind).toBe("open");
    expect(aiTrackState(fullCurriculum, "P4", required, true).kind).toBe("completed");
  });
});

describe("the Python line does not change", () => {
  it("never steps onto the AI track", () => {
    expect(pathOfStep(curriculum, "a1-l1")).toBeNull();
    const records = curriculum.pathSteps().map((step) => done(step.id));
    expect(nextStep(curriculum, "P3_P4", records)).toEqual({ kind: "exam", path: "P3_P4" });
  });
});
