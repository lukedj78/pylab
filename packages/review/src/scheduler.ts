import { DefaultScheduler, Rating } from "ts-fsrs";

/**
 * FSRS through ts-fsrs (PRD «ripasso FSRS», US-11), ported from Fluently: FSRS-6 with its default weights, desired
 * retention 0.90, no fuzz (the same answers give the same schedule, which the tests rely on). Short-term learning steps
 * are off: a learner opens PyLab once a day at most, so a forgotten card comes back on a later day, never ten minutes
 * later. Re-optimising the weights from a learner's own history needs about 1,000 reviews (`REOPTIMIZE_AFTER_REVIEWS`);
 * with one card per lesson that is far away, so the preset is used and `weights` stays an option.
 */
export const DESIRED_RETENTION = 0.9;
export const REOPTIMIZE_AFTER_REVIEWS = 1000;

/** How a review went, decided by the grading (the learner never rates themselves). */
export type ReviewGrade = "again" | "hard" | "good" | "easy";

/** The FSRS memory of one card, as stored in review_cards. State: 0 new · 1 learning · 2 review · 3 relearning. */
export type FsrsMemory = {
  state: 0 | 1 | 2 | 3;
  stability: number;
  difficulty: number;
  dueAt: Date;
  lastReviewAt: Date | null;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
};

/** What one review changed, for review_logs. */
export type FsrsReviewLog = {
  grade: ReviewGrade;
  stateBefore: FsrsMemory["state"];
  stabilityBefore: number;
  stabilityAfter: number;
  difficultyAfter: number;
  scheduledDays: number;
  dueAt: Date;
  /** Whole days since the previous review (0 for a new card). */
  elapsedDays: number;
};

export type SchedulerOptions = { weights?: readonly number[]; desiredRetention?: number };

type Scheduler = Awaited<ReturnType<typeof DefaultScheduler<"FSRS-6">>>;

const STATUS = ["new", "learning", "review", "relearning"] as const;
const RATING: Record<ReviewGrade, 1 | 2 | 3 | 4> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const cache = new Map<string, Promise<Scheduler>>();

function schedulerFor(options: SchedulerOptions): Promise<Scheduler> {
  const key = JSON.stringify([options.weights ?? null, options.desiredRetention ?? DESIRED_RETENTION]);
  let scheduler = cache.get(key);
  if (!scheduler) {
    scheduler = DefaultScheduler({
      version: "FSRS-6",
      desiredRetention: options.desiredRetention ?? DESIRED_RETENTION,
      enableShortTerm: false,
      enableFuzz: false,
      ...(options.weights ? { weights: [...options.weights] } : {}),
    });
    cache.set(key, scheduler);
  }
  return scheduler;
}

/** A card that has never been reviewed, due at `dueAt`. */
export function newMemory(dueAt: Date): FsrsMemory {
  return {
    state: 0,
    stability: 0,
    difficulty: 0,
    dueAt,
    lastReviewAt: null,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningStep: 0,
  };
}

const DAY_MS = 86_400_000;

/** Applies one graded review. Pure: the input memory is not changed. */
export async function scheduleReview(
  memory: FsrsMemory,
  grade: ReviewGrade,
  now: Date,
  options: SchedulerOptions = {},
): Promise<{ memory: FsrsMemory; log: FsrsReviewLog }> {
  const scheduler = await schedulerFor(options);
  const { card } = scheduler.review({
    // ts-fsrs wants a card id and its status; the id is not used for scheduling (no fuzz).
    card: { ...memory, cardId: "card", scheduleStatus: STATUS[memory.state] as "new" },
    grade: RATING[grade],
    now,
  });
  const next: FsrsMemory = {
    state: card.state as FsrsMemory["state"],
    stability: card.stability,
    difficulty: card.difficulty,
    dueAt: card.dueAt,
    lastReviewAt: card.lastReviewAt ?? now,
    reps: card.reps,
    lapses: card.lapses,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
  };
  return {
    memory: next,
    log: {
      grade,
      stateBefore: memory.state,
      stabilityBefore: memory.stability,
      stabilityAfter: next.stability,
      difficultyAfter: next.difficulty,
      scheduledDays: next.scheduledDays,
      dueAt: next.dueAt,
      elapsedDays: memory.lastReviewAt
        ? Math.max(0, Math.floor((now.getTime() - memory.lastReviewAt.getTime()) / DAY_MS))
        : 0,
    },
  };
}
