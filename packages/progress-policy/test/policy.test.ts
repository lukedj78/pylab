import { pathSteps } from "@pylab/paths";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dayOf,
  examReadiness,
  examReady,
  type LessonRecord,
  lessonStepCount,
  longestStreakWeeks,
  nextStep,
  POLICY,
  reviewMix,
  streakWeeks,
  upcomingReview,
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

  it("a path starts at its first lesson", () => {
    expect(nextStep("P4_P5", [])).toMatchObject({ kind: "lesson", place: { step: { id: "p4-m1-l1" } } });
  });
});

afterEach(() => {
  vi.doUnmock("@pylab/curriculum");
  vi.resetModules();
});

describe("the review mix", () => {
  const today = new Date("2026-12-14T08:00:00Z");
  const card = (lessonId: string, dueAt: string) => ({ lessonId, dueAt: new Date(dueAt) });

  it("nothing on the first day, nor before a card is due", () => {
    expect(reviewMix([], today)).toEqual([]);
    expect(reviewMix([card("p1-m1-l1", "2026-12-15T07:00:00Z")], today)).toEqual([]);
  });

  it("the cards FSRS says are due, the most overdue first, at most five", () => {
    const cards = [
      card("p1-m1-l1", "2026-12-14T07:00:00Z"), // due an hour ago
      card("p1-m1-l2", "2026-12-11T07:00:00Z"), // 3 days late
      card("p1-m1-l3", "2026-12-14T08:00:00Z"), // due right now
      card("p1-m1-l4", "2026-12-20T07:00:00Z"), // next week
      card("p1-m2-l1", "2026-12-09T07:00:00Z"), // 5 days late
      card("p1-m2-l2", "2026-11-30T07:00:00Z"), // 14 days late
      card("p1-m2-l3", "2026-12-13T07:00:00Z"), // yesterday
      card("gone-lesson", "2026-11-01T07:00:00Z"), // no longer in the curriculum
    ];
    const mix = reviewMix(cards, today);
    expect(mix).toHaveLength(POLICY.review.maxCards);
    expect(mix.map((c) => c.lessonId)).toEqual(["p1-m2-l2", "p1-m2-l1", "p1-m1-l2", "p1-m2-l3", "p1-m1-l1"]);
    expect(mix[0]).toEqual({ lessonId: "p1-m2-l2", overdueDays: 14 });
    expect(mix[4]).toEqual({ lessonId: "p1-m1-l1", overdueDays: 0 });
    // Five a day: three already reviewed today leave room for two; five or more, none.
    expect(reviewMix(cards, today, 3).map((c) => c.lessonId)).toEqual(["p1-m2-l2", "p1-m2-l1"]);
    expect(reviewMix(cards, today, 7)).toEqual([]);
  });

  it("says when the next cards come, and how many", () => {
    const cards = [
      card("p1-m1-l1", "2026-12-15T07:00:00Z"),
      card("p1-m1-l2", "2026-12-15T23:30:00Z"), // still the 15th in UTC, the 16th in Rome
      card("p1-m1-l3", "2026-12-18T07:00:00Z"),
      card("p1-m1-l4", "2026-12-14T07:00:00Z"), // due now: not "to come"
      card("gone-lesson", "2026-12-14T09:00:00Z"),
    ];
    expect(upcomingReview(cards, today, "UTC")).toEqual({ day: "2026-12-15", cards: 2 });
    expect(upcomingReview(cards, today, "Europe/Rome")).toEqual({ day: "2026-12-15", cards: 1 });
    expect(upcomingReview([card("p1-m1-l4", "2026-12-14T07:00:00Z")], today, "UTC")).toBeNull();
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

describe("exam readiness (US-13, PRD Decisions 6)", () => {
  const steps = pathSteps("P1_P2");
  const objectivesOf = (ids: readonly string[]) =>
    new Set(ids.flatMap((id) => steps.find((step) => step.id === id)?.objectives ?? []));
  const all = objectivesOf(steps.map((step) => step.id));
  const none = new Set<string>();

  it("at the start: nothing verified, the exam locked", () => {
    const readiness = examReadiness("P1_P2", [], none);
    expect(readiness.ready).toBe(false);
    expect(readiness.objectives).toEqual({ covered: 0, total: all.size });
    expect(readiness.modules).toEqual({ done: 0, total: 3 });
  });

  it("counts only the path's objectives backed by verified results", () => {
    const [first, second] = all;
    if (!first || !second) throw new Error("too few objectives");
    // An objective of another band is evidence too, but not for this path's exam.
    const readiness = examReadiness("P1_P2", [], new Set([first, second, "P2.FUN.1"]));
    expect(readiness.objectives).toEqual({ covered: 2, total: all.size });
    expect(readiness.ready).toBe(false);
  });

  it("a module finished counts, the exam still locked until the last one", () => {
    const firstModule = steps.filter((step) => step.id.startsWith("p1-m1-"));
    const readiness = examReadiness(
      "P1_P2",
      firstModule.map((step) => done(step.id)),
      none,
    );
    expect(readiness.modules).toEqual({ done: 1, total: 3 });
    expect(readiness.ready).toBe(false);
  });

  it("every module finished opens the exam, but backs no objective without verified results", () => {
    const lessons = steps.map((step) => done(step.id));
    const unverified = examReadiness("P1_P2", lessons, none);
    expect(unverified.ready).toBe(true);
    expect(examReady("P1_P2", lessons)).toBe(true);
    expect(unverified.objectives).toEqual({ covered: 0, total: all.size });
    expect(unverified.modules).toEqual({ done: 3, total: 3 });
    expect(examReadiness("P1_P2", lessons, all).objectives).toEqual({ covered: all.size, total: all.size });
  });

  it("verified results never open the exam before the modules are finished", () => {
    expect(examReadiness("P1_P2", [], all)).toMatchObject({ ready: false, objectives: { covered: all.size } });
  });

  it("a path with no lessons yet is never ready", async () => {
    // P4→P5 is written now: a band without modules is simulated by leaving it out of the curriculum.
    vi.resetModules();
    vi.doMock("@pylab/curriculum", async (importOriginal) => {
      const original = await importOriginal<typeof import("@pylab/curriculum")>();
      return { ...original, MODULES: original.MODULES.filter((module) => module.band !== "P4") };
    });
    const policy = await import("../src/index.ts");
    expect(policy.nextStep("P4_P5", [])).toEqual({ kind: "empty", path: "P4_P5" });
    expect(policy.examReadiness("P4_P5", [], none)).toEqual({
      objectives: { covered: 0, total: 0 },
      modules: { done: 0, total: 0 },
      ready: false,
    });
  });
});
