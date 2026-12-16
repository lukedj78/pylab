import { pathBands } from "@pylab/contracts";
import type { Curriculum } from "@pylab/curriculum";
import {
  type Db,
  getDb,
  type ItemOutcome,
  lessonProgressRepository,
  milestoneRepository,
  type ProfileRow,
  practiceHistoryRepository,
  profileRepository,
  reviewRepository,
} from "@pylab/db";
import { itemsSummary } from "@pylab/learner-model";
import { aiTrackMap, isProject, lessonPages, moduleSteps, PATHS, pathModules } from "@pylab/paths";
import {
  bestWeekDays,
  dayOf,
  evaluateMilestones,
  levelKey,
  longestStreakWeeks,
  MILESTONE_IDS,
  type MilestoneFacts,
  type MilestoneStatus,
  newlyEarned,
  POLICY,
  streakWeeks,
  type WeekSummary,
  weekHistory,
} from "@pylab/progress-policy";
import { loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import { DEFAULT_TIME_ZONE, type PracticeOptions } from "./practice.ts";

/**
 * Milestones (PRD Decisions 6): the rules live in @pylab/progress-policy; this reads the learner's history, boils it
 * down to the facts those rules read, and stores what became earned. No model, no extra cost. The practice actions
 * call `earnMilestones` after a graded attempt or a lesson and hand the new ones back to the page for the toast.
 */

type LessonRow = import("@pylab/db").LessonProgressRow;

/** The days with a graded practice attempt or a lesson finished, in the learner's time zone (placement and exam runs left out). */
function practiceDaysOf(rows: readonly LessonRow[], outcomes: readonly ItemOutcome[], timeZone: string): Set<string> {
  return new Set([
    ...outcomes.filter((outcome) => outcome.context === "practice").map((outcome) => dayOf(outcome.at, timeZone)),
    ...rows.flatMap((row) => (row.completedAt ? [dayOf(row.completedAt, timeZone)] : [])),
  ]);
}

/** The facts the rules read, from the stored history. Exported for the tests. */
export function milestoneFacts(
  curriculum: Curriculum,
  rows: readonly LessonRow[],
  outcomes: readonly ItemOutcome[],
  today: string,
  timeZone: string,
  levelPassed = false,
  reviewStreak = 0,
): MilestoneFacts {
  const shown = new Set(rows.flatMap((row) => row.solutionShown));
  const completed = new Set(rows.filter((row) => row.completedAt).map((row) => row.lessonId));
  // "First program" and "Error corrected" are about code: a right closed answer, or a closed item answered again, does not count.
  const codeOutcomes = outcomes.filter((outcome) => {
    const kind = curriculum.getItem(outcome.itemId)?.kind;
    return kind !== undefined && kind !== "multiple_choice" && kind !== "predict_output";
  });
  const byItem = new Map<string, ItemOutcome[]>();
  for (const outcome of [...codeOutcomes].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    byItem.set(outcome.itemId, [...(byItem.get(outcome.itemId) ?? []), outcome]);
  }
  let errorsFixed = 0;
  for (const [itemId, attempts] of byItem) {
    if (shown.has(itemId)) continue;
    const firstFail = attempts.findIndex((attempt) => !attempt.passed);
    if (firstFail !== -1 && attempts.slice(firstFail + 1).some((attempt) => attempt.passed)) errorsFixed += 1;
  }
  let bestFirstTry = 0;
  for (const row of rows) {
    // A lesson of either track: an AI lesson counts like a Python one (#13).
    const step = curriculum.getLesson(row.lessonId);
    if (!step || isProject(step)) continue;
    const exercises = lessonPages(step).flatMap((page) =>
      page.kind === "item" && page.phase === "practice" ? [page.itemId] : [],
    );
    bestFirstTry = Math.max(bestFirstTry, itemsSummary(exercises, outcomes, new Set(row.solutionShown)).firstTry);
  }
  const lessonsWithoutHelp = rows.filter(
    (row) =>
      row.completedAt && row.solutionShown.length === 0 && Object.values(row.hints).every((count) => count === 0),
  ).length;
  const modulesCompleted =
    PATHS.flatMap((path) => pathModules(curriculum, path)).filter((module) =>
      moduleSteps(module).every((step) => completed.has(step.id)),
    ).length + aiTrackMap(curriculum, completed).modules.filter((entry) => entry.status === "done").length;
  const practiceDays = practiceDaysOf(rows, outcomes, timeZone);
  return {
    passedAttempts: codeOutcomes.filter((outcome) => outcome.passed).length,
    lessonsCompleted: completed.size,
    modulesCompleted,
    // The level-up exam (#30): the band it earned is the one the level milestone is about.
    levelPassed,
    bestFirstTryInLesson: bestFirstTry,
    errorsFixed,
    lessonsWithoutHelp,
    reviewStreak,
    practiceDays: practiceDays.size,
    bestWeekDays: bestWeekDays(practiceDays),
    streakWeeks: streakWeeks(practiceDays, today),
  };
}

export interface MilestoneView extends MilestoneStatus {
  /** When it was earned; null while it is not. */
  readonly earnedAt: Date | null;
  /** Earned and not looked at yet: Today shows the "new" mark. */
  readonly isNew: boolean;
}

/**
 * The band the level milestone is about: the highest band the learner has earned with an exam, and until the first one
 * the band their path leads to (before a path is chosen, P2). Passing an exam earns it at once.
 */
const levelBandOf = (profile: ProfileRow | null | undefined) =>
  profile?.earnedBand ?? pathBands(profile?.currentPath ?? "P1_P2").to;

/** Every milestone but the level one: once all are stored, only a new band can earn anything. */
const FIXED_KEYS = MILESTONE_IDS.filter((id) => id !== "level");

async function load(
  curriculum: Curriculum,
  db: Db,
  learner: Learner,
  now: Date,
  timeZone: string,
  profile: ProfileRow | null | undefined,
) {
  const [rows, outcomes, reviews] = await Promise.all([
    lessonProgressRepository.list(db, learner.userId),
    practiceHistoryRepository.outcomesSince(db, learner.userId, new Date(0)),
    reviewRepository.recentResults(db, learner.userId, POLICY.milestones.reviewCards),
  ]);
  const today = dayOf(now, timeZone);
  // Review cards remembered in a row, back from the latest answer ("Memoria in forma").
  const remembered = reviews.findIndex((correct) => !correct);
  const facts = milestoneFacts(
    curriculum,
    rows,
    outcomes,
    today,
    timeZone,
    Boolean(profile?.earnedBand),
    remembered === -1 ? reviews.length : remembered,
  );
  return {
    statuses: evaluateMilestones(facts, levelBandOf(profile)),
    days: practiceDaysOf(rows, outcomes, timeZone),
    today,
  };
}

/**
 * Stores the milestones that are earned and not stored yet, and returns their keys: what just happened. Calling it
 * again returns nothing. It never throws: a milestone must not get in the way of the practice that triggered it.
 */
export async function earnMilestones(learner: Learner, options: PracticeOptions = {}): Promise<string[]> {
  try {
    const db = options.db ?? getDb();
    const now = options.now ?? new Date();
    const curriculum = await loadCurriculum({ ...options, db });
    const [profile, stored] = await Promise.all([
      profileRepository.get(db, learner.userId),
      milestoneRepository.list(db, learner.userId),
    ]);
    const keys = new Set(stored.map((row) => row.key));
    // A learner who has every milestone costs this one small read, not the whole history.
    if (FIXED_KEYS.every((id) => keys.has(id)) && keys.has(levelKey(levelBandOf(profile)))) return [];
    const { statuses } = await load(curriculum, db, learner, now, options.timeZone ?? DEFAULT_TIME_ZONE, profile);
    return await milestoneRepository.record(db, learner.userId, newlyEarned(statuses, keys), now);
  } catch (error) {
    console.warn("[milestones] could not evaluate", error instanceof Error ? error.message : error);
    return [];
  }
}

async function milestoneViews(curriculum: Curriculum, db: Db, learner: Learner, now: Date, timeZone: string) {
  const [profile, stored] = await Promise.all([
    profileRepository.get(db, learner.userId),
    milestoneRepository.list(db, learner.userId),
  ]);
  const { statuses, days, today } = await load(curriculum, db, learner, now, timeZone, profile);
  const fresh = newlyEarned(statuses, new Set(stored.map((row) => row.key)));
  // Catching up is a bonus: a failed write must not break the page that only reads.
  await milestoneRepository.record(db, learner.userId, fresh, now).catch((error: unknown) => {
    console.warn("[milestones] could not store", error instanceof Error ? error.message : error);
    return [];
  });
  const rows = new Map(
    [...stored, ...(await milestoneRepository.list(db, learner.userId))].map((row) => [row.key, row] as const),
  );
  const views: MilestoneView[] = statuses.map((status) => {
    const row = rows.get(status.key);
    // A milestone earned is stored for good, even if the rules would not say so today.
    const earned = status.state === "earned" || row !== undefined;
    return {
      ...status,
      state: earned ? "earned" : status.state,
      earnedAt: earned ? (row?.earnedAt ?? now) : null,
      isNew: earned && row !== undefined && row.seenAt === null,
    };
  });
  return { views, days, today };
}

/** Every milestone with its state, for the milestones page and Today. Catches up on any milestone earned meanwhile. */
export async function getMilestones(learner: Learner, options: PracticeOptions = {}): Promise<MilestoneView[]> {
  const db = options.db ?? getDb();
  const { views } = await milestoneViews(
    await loadCurriculum({ ...options, db }),
    db,
    learner,
    options.now ?? new Date(),
    options.timeZone ?? DEFAULT_TIME_ZONE,
  );
  return views;
}

/** What the milestones page shows (board G3): every milestone and the last 13 weeks with the series, the record, the total. */
export interface MilestoneBoard {
  readonly milestones: readonly MilestoneView[];
  readonly weeks: readonly WeekSummary[];
  readonly streakWeeks: number;
  readonly recordWeeks: number;
  readonly totalSessions: number;
}

export async function getMilestoneBoard(learner: Learner, options: PracticeOptions = {}): Promise<MilestoneBoard> {
  const db = options.db ?? getDb();
  const { views, days, today } = await milestoneViews(
    await loadCurriculum({ ...options, db }),
    db,
    learner,
    options.now ?? new Date(),
    options.timeZone ?? DEFAULT_TIME_ZONE,
  );
  return {
    milestones: views,
    weeks: weekHistory(days, today, 13),
    streakWeeks: streakWeeks(days, today),
    recordWeeks: longestStreakWeeks(days, today),
    totalSessions: days.size,
  };
}

/** The learner looked at these: the "new" mark goes away. */
export async function markMilestonesSeen(learner: Learner, keys: readonly string[], options: PracticeOptions = {}) {
  await milestoneRepository.markSeen(options.db ?? getDb(), learner.userId, keys, options.now);
}
