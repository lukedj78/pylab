import { pathSteps } from "@pylab/paths";
import { describe, expect, it } from "vitest";
import {
  dayOf,
  examReady,
  type LessonRecord,
  lessonStepCount,
  longestStreakWeeks,
  nextStep,
  POLICY,
  reviewMix,
  streakWeeks,
  weekHistory,
  weekProgress,
  weekStart,
} from "../src/index.ts";

const done = (lessonId: string, completedAt = "2026-12-01T10:00:00Z"): LessonRecord => ({
  lessonId,
  step: 5,
  completedAt: new Date(completedAt),
});

describe("the next lesson", () => {
  it("at the start of the path: the first lesson, from the concept", () => {
    const next = nextStep("P1_P2", []);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 0, started: false });
    if (next.kind === "lesson") expect(next.place.step.id).toBe("p1-m1-l1");
  });

  it("mid-module: resumes the open lesson at its step", () => {
    const next = nextStep("P1_P2", [done("p1-m1-l1"), { lessonId: "p1-m1-l2", step: 2, completedAt: null }]);
    expect(next).toMatchObject({ kind: "lesson", resumeStep: 2, started: true });
    if (next.kind === "lesson") expect(next.place).toMatchObject({ position: 2 });
  });

  it("never resumes past the last step", () => {
    const next = nextStep("P1_P2", [{ lessonId: "p1-m1-l1", step: 99, completedAt: null }]);
    expect(next.kind === "lesson" && next.resumeStep).toBe(4);
  });

  it("at a module's end: the project, then the next module", () => {
    const m1 = pathSteps("P1_P2").filter((s) => s.id.startsWith("p1-m1-"));
    const lessonsOnly = m1.filter((s) => !s.id.endsWith("project")).map((s) => done(s.id));
    const project = nextStep("P1_P2", lessonsOnly);
    expect(project.kind === "lesson" && project.place.step.id).toBe("p1-m1-project");
    expect(project.kind === "lesson" && lessonStepCount(project.place.step)).toBe(2);
    const after = nextStep(
      "P1_P2",
      m1.map((s) => done(s.id)),
    );
    expect(after.kind === "lesson" && after.place.step.id).toBe("p1-m2-l1");
  });

  it("everything done: ready for the exam", () => {
    const all = pathSteps("P1_P2").map((s) => done(s.id));
    expect(nextStep("P1_P2", all)).toEqual({ kind: "exam", path: "P1_P2" });
    expect(examReady("P1_P2", all)).toBe(true);
    expect(examReady("P1_P2", all.slice(1))).toBe(false);
  });

  it("a path without content says so", () => {
    expect(nextStep("P3_P4", [])).toEqual({ kind: "empty", path: "P3_P4" });
  });
});

describe("the review mix", () => {
  const today = new Date("2026-12-14T08:00:00Z");
  it("nothing on the first day", () => {
    expect(reviewMix([], today)).toEqual([]);
    expect(reviewMix([done("p1-m1-l1", "2026-12-14T07:00:00Z")], today)).toEqual([]);
  });

  it("due lessons on the fixed intervals with a day of grace, the oldest first, at most five", () => {
    const lessons = [
      done("p1-m1-l1", "2026-12-13T07:00:00Z"), // 1 day
      done("p1-m1-l2", "2026-12-11T07:00:00Z"), // 3 days
      done("p1-m1-l3", "2026-12-06T07:00:00Z"), // 8 days: 7 plus grace
      done("p1-m1-l4", "2025-12-07T07:00:00Z"), // a year: past the last interval
      done("p1-m2-l1", "2026-12-09T07:00:00Z"), // 5 days: between intervals
      done("p1-m2-l2", "2026-11-30T07:00:00Z"), // 14 days
      done("p1-m2-l3", "2026-11-14T07:00:00Z"), // 30 days
      done("p1-m2-l4", "2026-12-12T07:00:00Z"), // 2 days: 1 plus grace
      { lessonId: "p1-m3-l1", step: 1, completedAt: null },
      done("gone-lesson", "2026-12-13T07:00:00Z"),
    ];
    const mix = reviewMix(lessons, today);
    expect(mix).toHaveLength(POLICY.review.maxCards);
    expect(mix.map((c) => c.lessonId)).toEqual(["p1-m2-l3", "p1-m2-l2", "p1-m1-l3", "p1-m1-l2", "p1-m2-l4"]);
    expect(mix[0]).toEqual({ lessonId: "p1-m2-l3", ageDays: 30 });
  });
});

describe("the week and the streak", () => {
  it("days in the learner's time zone", () => {
    expect(dayOf(new Date("2026-12-14T23:30:00Z"), "Europe/Rome")).toBe("2026-12-15");
    expect(dayOf(new Date("2026-12-14T23:30:00Z"), "UTC")).toBe("2026-12-14");
  });

  it("weeks start on Monday", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // Sunday
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
  });

  it("draws this week: practised days, today and the days to come", () => {
    const week = weekProgress(new Set(["2026-12-14", "2026-12-15", "2026-12-17", "2026-12-10"]), "2026-12-18");
    expect(week.days.map((d) => d.practised)).toEqual([true, true, false, true, false, false, false]);
    expect(week.days.findIndex((d) => d.today)).toBe(4);
    expect(week.days.filter((d) => d.future)).toHaveLength(2);
    expect(week).toMatchObject({ practisedDays: 3, goalDays: 5, goalMet: false });
  });

  it("counts full weeks that met the goal; this week only once met", () => {
    const weekOf = (monday: string, count: number) =>
      Array.from({ length: count }, (_, i) => {
        const d = new Date(`${monday}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + i);
        return d.toISOString().slice(0, 10);
      });
    const days = new Set([...weekOf("2026-11-23", 5), ...weekOf("2026-11-30", 6), ...weekOf("2026-12-07", 5)]);
    expect(streakWeeks(days, "2026-12-15")).toBe(3);
    const withThisWeek = new Set([...days, ...weekOf("2026-12-14", 5)]);
    expect(streakWeeks(withThisWeek, "2026-12-19")).toBe(4);
    const broken = new Set([...weekOf("2026-11-23", 5), ...weekOf("2026-12-07", 2)]);
    expect(streakWeeks(broken, "2026-12-15")).toBe(0);
  });
});

describe("weekHistory", () => {
  // 2026-12-14 is a Monday; today is Friday 2026-12-18 of the week that starts on the 14th.
  const days = (...list: string[]) => new Set(list);
  const week = (monday: string, count: number) =>
    Array.from({ length: count }, (_, index) => new Date(Date.parse(`${monday}T00:00:00Z`) + index * 86_400_000)).map(
      (date) => date.toISOString().slice(0, 10),
    );

  it("lists eight weeks, oldest first, the current one last", () => {
    const history = weekHistory(days(), "2026-12-18");
    expect(history).toHaveLength(8);
    expect(history[7]).toEqual({ start: "2026-12-14", practisedDays: 0, state: "current" });
    expect(history[0]?.start).toBe("2026-10-26");
  });

  it("tells a met week, a partial one and an empty one apart", () => {
    const practised = days(...week("2026-12-07", 5), ...week("2026-11-30", 2));
    const history = weekHistory(practised, "2026-12-18");
    expect(history[6]).toMatchObject({ start: "2026-12-07", practisedDays: 5, state: "met" });
    expect(history[5]).toMatchObject({ start: "2026-11-30", practisedDays: 2, state: "partial" });
    expect(history[4]).toMatchObject({ practisedDays: 0, state: "none" });
  });

  it("shows the current week as it is going, never as missed", () => {
    expect(weekHistory(days("2026-12-14"), "2026-12-18")[7]).toMatchObject({ practisedDays: 1, state: "current" });
    expect(weekHistory(days(...week("2026-12-14", 5)), "2026-12-18")[7]).toMatchObject({
      practisedDays: 5,
      state: "current",
    });
  });

  it("holds on a Sunday, over a new year and over a leap day", () => {
    // 2027-01-03 is a Sunday: its week started on Monday 2026-12-28.
    const sunday = weekHistory(days("2026-12-28", "2027-01-03"), "2027-01-03");
    expect(sunday[7]).toMatchObject({ start: "2026-12-28", practisedDays: 2, state: "current" });
    expect(sunday[0]?.start).toBe("2026-11-09");
    // 2028-02-29 exists: it counts in the week of Monday 2028-02-28.
    expect(weekHistory(days("2028-02-28", "2028-02-29"), "2028-03-01")[7]).toMatchObject({
      start: "2028-02-28",
      practisedDays: 2,
    });
  });
});

describe("longestStreakWeeks", () => {
  const run = (monday: string, count: number) =>
    Array.from({ length: count }, (_, index) =>
      new Date(Date.parse(`${monday}T00:00:00Z`) + index * 86_400_000).toISOString().slice(0, 10),
    );
  it("is zero without any session", () => {
    expect(longestStreakWeeks(new Set(), "2026-12-18")).toBe(0);
  });
  it("finds the longest run of goal weeks, not the current one", () => {
    // Three goal weeks (Nov 9, 16, 23), a week short of the goal, then one goal week (Dec 7).
    const days = new Set([
      ...run("2026-11-09", 5),
      ...run("2026-11-16", 5),
      ...run("2026-11-23", 5),
      ...run("2026-11-30", 2),
      ...run("2026-12-07", 5),
    ]);
    expect(longestStreakWeeks(days, "2026-12-18")).toBe(3);
    expect(streakWeeks(days, "2026-12-18")).toBe(1);
  });
  it("counts the current week once it has met the goal", () => {
    expect(longestStreakWeeks(new Set(run("2026-12-14", 5)), "2026-12-18")).toBe(1);
  });
});
