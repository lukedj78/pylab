import type { Band } from "@pylab/contracts";
import { POLICY } from "./config.ts";

/**
 * The milestones (PRD Decisions 6, boards G1–G5): twelve things worth noticing, each tied to how the learner learns,
 * not to how long they stay. Pure and deterministic: the services read the learner's history, boil it down to
 * `MilestoneFacts` and store what became earned. No model is involved. Nothing is locked or hidden: a milestone not
 * yet earned says how to earn it, and using the tutor takes nothing away.
 */

export type MilestoneGroup = "learn" | "method" | "constancy";

export const MILESTONE_IDS = [
  "first-run",
  "first-lesson",
  "first-module",
  "level",
  "first-try",
  "error-fixed",
  "no-hints",
  "review-5",
  "sessions-3",
  "sessions-10",
  "week-full",
  "streak-4",
] as const;
export type MilestoneId = (typeof MILESTONE_IDS)[number];

export const MILESTONE_GROUPS: Record<MilestoneId, MilestoneGroup> = {
  "first-run": "learn",
  "first-lesson": "learn",
  "first-module": "learn",
  level: "learn",
  "first-try": "method",
  "error-fixed": "method",
  "no-hints": "method",
  "review-5": "method",
  "sessions-3": "constancy",
  "sessions-10": "constancy",
  "week-full": "constancy",
  "streak-4": "constancy",
};

/** What the services boil the learner's history down to. Every field is a count or a flag. */
export interface MilestoneFacts {
  /** Graded attempts that passed (a code run with every test green, or a right closed answer). */
  readonly passedAttempts: number;
  readonly lessonsCompleted: number;
  /** Modules whose every step, mini-project included, is finished. */
  readonly modulesCompleted: number;
  /** The exam of the learner's current path was passed (it arrives with #30). */
  readonly levelPassed: boolean;
  /** The most exercises of one lesson passed at the first attempt, without the solution shown. */
  readonly bestFirstTryInLesson: number;
  /** Items that failed at first and later passed. */
  readonly errorsFixed: number;
  /** Finished lessons where no hint was asked and no solution shown. */
  readonly lessonsWithoutHelp: number;
  /** Review cards remembered in a row (it arrives with #26). */
  readonly reviewStreak: number;
  /** Days with at least one graded attempt or lesson finished. */
  readonly practiceDays: number;
  /** The most practice days any single week holds. */
  readonly bestWeekDays: number;
  /** Weeks in a row that met the weekly goal, as `streakWeeks` counts them. */
  readonly streakWeeks: number;
}

export type MilestoneState = "earned" | "progress" | "todo";

export interface MilestoneStatus {
  /** The stored key: the id, or `level-P2` for the level milestone of the band the learner is heading to. */
  readonly key: string;
  readonly id: MilestoneId;
  readonly group: MilestoneGroup;
  readonly state: MilestoneState;
  /** For counting milestones that are not earned yet: how far along. */
  readonly progress?: { readonly done: number; readonly total: number };
}

export const levelKey = (band: Band) => `level-${band}`;

function counting(id: MilestoneId, key: string, done: number, total: number): MilestoneStatus {
  const group = MILESTONE_GROUPS[id];
  if (done >= total) return { key, id, group, state: "earned" };
  if (done > 0) return { key, id, group, state: "progress", progress: { done, total } };
  return { key, id, group, state: "todo" };
}

const flag = (id: MilestoneId, key: string, earned: boolean): MilestoneStatus => ({
  key,
  id,
  group: MILESTONE_GROUPS[id],
  state: earned ? "earned" : "todo",
});

/**
 * The state of every milestone for these facts. `levelBand` is the band the learner's current path leads to (P1→P2
 * leads to P2; the top path leads to P5); without one the level milestone is left out.
 */
export function evaluateMilestones(facts: MilestoneFacts, levelBand: Band | null): MilestoneStatus[] {
  const m = POLICY.milestones;
  const list: MilestoneStatus[] = [
    flag("first-run", "first-run", facts.passedAttempts >= 1),
    flag("first-lesson", "first-lesson", facts.lessonsCompleted >= 1),
    flag("first-module", "first-module", facts.modulesCompleted >= 1),
  ];
  if (levelBand) list.push(flag("level", levelKey(levelBand), facts.levelPassed));
  list.push(
    counting("first-try", "first-try", facts.bestFirstTryInLesson, m.firstTryExercises),
    flag("error-fixed", "error-fixed", facts.errorsFixed >= 1),
    flag("no-hints", "no-hints", facts.lessonsWithoutHelp >= 1),
    counting("review-5", "review-5", facts.reviewStreak, m.reviewCards),
    counting("sessions-3", "sessions-3", facts.practiceDays, m.sessionsFew),
    counting("sessions-10", "sessions-10", facts.practiceDays, m.sessionsMany),
    counting("week-full", "week-full", facts.bestWeekDays, POLICY.week.goalDays),
    counting("streak-4", "streak-4", facts.streakWeeks, m.streakWeeks),
  );
  return list;
}

/** The keys of the earned milestones that are not stored yet: what just happened. */
export function newlyEarned(statuses: readonly MilestoneStatus[], stored: ReadonlySet<string>): string[] {
  return statuses.filter((status) => status.state === "earned" && !stored.has(status.key)).map((s) => s.key);
}
