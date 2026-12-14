import { describe, expect, it } from "vitest";
import {
  bestWeekDays,
  evaluateMilestones,
  levelKey,
  MILESTONE_IDS,
  type MilestoneFacts,
  type MilestoneStatus,
  newlyEarned,
} from "../src/index.ts";

const none: MilestoneFacts = {
  passedAttempts: 0,
  lessonsCompleted: 0,
  modulesCompleted: 0,
  levelPassed: false,
  bestFirstTryInLesson: 0,
  errorsFixed: 0,
  lessonsWithoutHelp: 0,
  reviewStreak: 0,
  practiceDays: 0,
  bestWeekDays: 0,
  streakWeeks: 0,
};
const stateOf = (statuses: MilestoneStatus[], id: string) => statuses.find((s) => s.id === id);

describe("the milestones", () => {
  it("lists the twelve milestones, all visible and none earned at the start", () => {
    const all = evaluateMilestones(none, "P2");
    expect(all.map((s) => s.id).sort()).toEqual([...MILESTONE_IDS].sort());
    expect(all).toHaveLength(12);
    expect(all.every((s) => s.state === "todo")).toBe(true);
  });

  it("is deterministic: the same facts give the same answer", () => {
    const facts = { ...none, passedAttempts: 3, practiceDays: 2 };
    expect(evaluateMilestones(facts, "P2")).toEqual(evaluateMilestones({ ...facts }, "P2"));
  });

  it.each([
    ["first-run", { passedAttempts: 1 }],
    ["first-lesson", { lessonsCompleted: 1 }],
    ["first-module", { modulesCompleted: 1 }],
    ["level", { levelPassed: true }],
    ["error-fixed", { errorsFixed: 1 }],
    ["no-hints", { lessonsWithoutHelp: 1 }],
  ] as const)("%s is earned by its fact and not before", (id, patch) => {
    expect(stateOf(evaluateMilestones(none, "P2"), id)?.state).toBe("todo");
    expect(stateOf(evaluateMilestones({ ...none, ...patch }, "P2"), id)?.state).toBe("earned");
  });

  it.each([
    ["first-try", "bestFirstTryInLesson", 3],
    ["review-5", "reviewStreak", 5],
    ["sessions-3", "practiceDays", 3],
    ["sessions-10", "practiceDays", 10],
    ["week-full", "bestWeekDays", 5],
    ["streak-4", "streakWeeks", 4],
  ] as const)("%s: todo, then in progress, then earned at %i", (id, fact, total) => {
    const at = (value: number) => stateOf(evaluateMilestones({ ...none, [fact]: value }, "P2"), id);
    expect(at(0)).toMatchObject({ state: "todo" });
    expect(at(1)).toMatchObject({ state: "progress", progress: { done: 1, total } });
    expect(at(total - 1)?.state).toBe(total - 1 >= 1 ? "progress" : "todo");
    expect(at(total)).toMatchObject({ state: "earned" });
    expect(at(total + 3)).toMatchObject({ state: "earned" });
  });

  it("three and ten sessions share the practice days and match the PRD's D7 and D30 thresholds", () => {
    const seven = evaluateMilestones({ ...none, practiceDays: 7 }, "P2");
    expect(stateOf(seven, "sessions-3")?.state).toBe("earned");
    expect(stateOf(seven, "sessions-10")).toMatchObject({ state: "progress", progress: { done: 7, total: 10 } });
  });

  it("the level milestone is keyed by the band the path leads to, and left out at the top of the scale", () => {
    expect(stateOf(evaluateMilestones(none, "P2"), "level")?.key).toBe(levelKey("P2"));
    expect(stateOf(evaluateMilestones(none, "P3"), "level")?.key).toBe("level-P3");
    expect(evaluateMilestones(none, null)).toHaveLength(11);
  });

  it("newlyEarned reports an earned milestone once, then nothing", () => {
    const statuses = evaluateMilestones({ ...none, passedAttempts: 2, lessonsCompleted: 1 }, "P2");
    expect(newlyEarned(statuses, new Set())).toEqual(["first-run", "first-lesson"]);
    expect(newlyEarned(statuses, new Set(["first-run", "first-lesson"]))).toEqual([]);
  });
});

describe("the best week", () => {
  it("is the most practice days in a single Monday-to-Sunday week", () => {
    expect(bestWeekDays(new Set())).toBe(0);
    // 2026-12-07 is a Monday; 12-13 a Sunday; 12-14 the next Monday.
    const days = new Set(["2026-12-07", "2026-12-09", "2026-12-13", "2026-12-14", "2026-12-15"]);
    expect(bestWeekDays(days)).toBe(3);
  });
});
