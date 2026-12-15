import { describe, expect, it } from "vitest";
import { aiTrackEventSchemas } from "../src/index.ts";

// The AI track's events (#21): ids, counts and outcomes only; a property nobody planned is refused.
describe("the AI track's events", () => {
  const samples = {
    track_opened: { track: "ai", lessonId: "a1-l1" },
    ai_lesson_completed: { lessonId: "a1-l2", moduleId: "a1", position: 2, of: 6, project: false, seconds: 540 },
    ai_project_started: { attemptId: "att-1", retake: false },
    ai_project_submitted: {
      attemptId: "att-1",
      passed: true,
      testsPassed: 5,
      testsTotal: 5,
      modelCalls: 3,
      costCents: 12,
    },
    ai_exam_passed: { attemptId: "att-1", retake: false, duration_seconds: 2400 },
  } as const;

  it("are the five of the PRD", () => {
    expect(Object.keys(aiTrackEventSchemas).sort()).toEqual(Object.keys(samples).sort());
  });

  it("accept ids, counts and outcomes", () => {
    for (const [event, properties] of Object.entries(samples)) {
      expect(aiTrackEventSchemas[event as keyof typeof samples].safeParse(properties).success, event).toBe(true);
    }
  });

  it("refuse any property not planned: item text, code, a model's answer, an email", () => {
    for (const [event, properties] of Object.entries(samples)) {
      const schema = aiTrackEventSchemas[event as keyof typeof samples];
      for (const extra of [{ code: "print(1)" }, { prompt: "Classify…" }, { answer: "positive" }, { email: "a@b.c" }]) {
        expect(schema.safeParse({ ...properties, ...extra }).success, `${event} ${Object.keys(extra)[0]}`).toBe(false);
      }
    }
  });

  it("refuse a module outside A1–A5 and a negative count", () => {
    expect(
      aiTrackEventSchemas.ai_lesson_completed.safeParse({ ...samples.ai_lesson_completed, moduleId: "p3-m1" }).success,
    ).toBe(false);
    expect(
      aiTrackEventSchemas.ai_lesson_completed.safeParse({ ...samples.ai_lesson_completed, seconds: -1 }).success,
    ).toBe(false);
  });
});
