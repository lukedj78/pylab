import type { LearningPath } from "@pylab/contracts";
import { getLesson } from "@pylab/curriculum";
import { lessonPages, type PathStep, pathMap, type StepPlace } from "@pylab/paths";
import { POLICY } from "./config.ts";

export { POLICY } from "./config.ts";
export * from "./milestones.ts";

/**
 * @pylab/progress-policy — what to do today (PRD US-7; the progress agent "uses rules in code, no model"). The same
 * input always gives the same answer. Pure: the services read the lesson progress and the practice days from the
 * database and hand them in.
 */

/** A lesson the learner opened, as the policy reads it. */
export interface LessonRecord {
  readonly lessonId: string;
  /** The furthest step reached (0 the concept). */
  readonly step: number;
  readonly completedAt: Date | null;
}

export type NextStep =
  | {
      readonly kind: "lesson";
      readonly place: StepPlace;
      /** The step to resume at: 0 for a lesson never opened. */
      readonly resumeStep: number;
      /** Whether this lesson was started earlier ("Continue the lesson" rather than "Start"). */
      readonly started: boolean;
    }
  /** Every step of the path is done: the level-up exam is next. */
  | { readonly kind: "exam"; readonly path: LearningPath }
  /** The path has no content yet (bands above P1 are written lot by lot). */
  | { readonly kind: "empty"; readonly path: LearningPath };

/** The pages of a lesson: the concept, then each practice item, then each check item (a project: brief, item). */
export function lessonStepCount(step: PathStep): number {
  return lessonPages(step).length;
}

/**
 * Rule 1, the next lesson: linear, the first step of the path not finished. An unfinished lesson is resumed where
 * it was left, never restarted.
 */
export function nextStep(path: LearningPath, lessons: readonly LessonRecord[]): NextStep {
  const completed = new Set(lessons.filter((lesson) => lesson.completedAt).map((lesson) => lesson.lessonId));
  const map = pathMap(path, completed);
  if (map.total === 0) return { kind: "empty", path };
  if (!map.current) return { kind: "exam", path };
  const place = map.current;
  const record = lessons.find((lesson) => lesson.lessonId === place.step.id);
  const last = lessonStepCount(place.step) - 1;
  return {
    kind: "lesson",
    place,
    resumeStep: Math.min(record?.step ?? 0, last),
    started: record !== undefined,
  };
}

/** Rule 4, exam readiness on Today: every step of the path finished. */
export function examReady(path: LearningPath, lessons: readonly LessonRecord[]): boolean {
  return nextStep(path, lessons).kind === "exam";
}

// ── Rule 2: the review mix ──────────────────────────────────────────────────────────────────────────────────────

export interface ReviewCard {
  /** The lesson whose "remember" line the card asks about. */
  readonly lessonId: string;
  /** Days since the lesson was finished. */
  readonly ageDays: number;
}

const DAY_MS = 86_400_000;

function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / DAY_MS);
}

/**
 * The 2-minute review before the lesson: finished lessons whose card is due on the fixed intervals (with a short grace), the most
 * overdue first, at most `maxCards`. Empty on the first day (nothing finished yet). Spaced repetition (#26) replaces
 * the fixed intervals with FSRS; the shape stays.
 */
export function reviewMix(lessons: readonly LessonRecord[], today: Date): ReviewCard[] {
  const intervals = POLICY.review.intervalsDays;
  return lessons
    .flatMap((lesson) => {
      if (!lesson.completedAt || !getLesson(lesson.lessonId)) return [];
      const age = daysBetween(lesson.completedAt, today);
      if (age < (intervals[0] ?? 1)) return [];
      // Due on an interval's day, or within the grace days after it (a day off does not lose the card).
      const due = intervals.some((days) => age >= days && age <= days + POLICY.review.graceDays);
      return due ? [{ lessonId: lesson.lessonId, ageDays: age }] : [];
    })
    .sort((a, b) => b.ageDays - a.ageDays || a.lessonId.localeCompare(b.lessonId))
    .slice(0, POLICY.review.maxCards);
}

// ── Rule 3: the week and the streak ─────────────────────────────────────────────────────────────────────────────

/** A calendar day, YYYY-MM-DD, in the learner's time zone. */
export type Day = string;

/** The calendar day of an instant in a time zone. */
export function dayOf(at: Date, timeZone: string): Day {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(at)
    .reduce<Record<string, string>>((out, part) => {
      out[part.type] = part.value;
      return out;
    }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function parseDay(day: Day): Date {
  return new Date(`${day}T00:00:00Z`);
}

function formatDay(date: Date): Day {
  return date.toISOString().slice(0, 10);
}

function addDays(day: Day, days: number): Day {
  return formatDay(new Date(parseDay(day).getTime() + days * DAY_MS));
}

/** The Monday of the week a day falls in. */
export function weekStart(day: Day): Day {
  const weekday = parseDay(day).getUTCDay(); // 0 Sunday
  const back = (weekday - POLICY.week.startsOn + 7) % 7;
  return addDays(day, -back);
}

export interface WeekProgress {
  /** Monday to Sunday, each with whether the learner practised that day and whether it is today or in the future. */
  readonly days: readonly {
    readonly day: Day;
    readonly practised: boolean;
    readonly today: boolean;
    readonly future: boolean;
  }[];
  readonly practisedDays: number;
  readonly goalDays: number;
  readonly goalMet: boolean;
}

/** This week as board C1 draws it: one square per day, "3 sessions out of 5". */
export function weekProgress(practiceDays: ReadonlySet<Day>, today: Day): WeekProgress {
  const monday = weekStart(today);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(monday, index);
    return { day, practised: practiceDays.has(day), today: day === today, future: day > today };
  });
  const practisedDays = days.filter((entry) => entry.practised).length;
  return { days, practisedDays, goalDays: POLICY.week.goalDays, goalMet: practisedDays >= POLICY.week.goalDays };
}

export type WeekState = "met" | "partial" | "none" | "current";

export interface WeekSummary {
  /** The Monday of the week. */
  readonly start: Day;
  readonly practisedDays: number;
  /** `met`: the goal was reached; `partial`: some days, short of the goal; `none`: no session; `current`: this week, still going. */
  readonly state: WeekState;
}

/**
 * The last `weeks` weeks, oldest first, the current one last (Week History, board G1). A week is never a failure: it
 * is met, partial or empty, and the current one is shown as it is, not judged, because it is still going.
 */
export function weekHistory(practiceDays: ReadonlySet<Day>, today: Day, weeks = 8): WeekSummary[] {
  const thisMonday = weekStart(today);
  return Array.from({ length: weeks }, (_, index) => {
    const start = addDays(thisMonday, -7 * (weeks - 1 - index));
    const practisedDays = Array.from({ length: 7 }, (_, offset) => addDays(start, offset)).filter((day) =>
      practiceDays.has(day),
    ).length;
    const state: WeekState =
      start === thisMonday
        ? "current"
        : practisedDays >= POLICY.week.goalDays
          ? "met"
          : practisedDays > 0
            ? "partial"
            : "none";
    return { start, practisedDays, state };
  });
}

/**
 * Streak weeks: consecutive weeks, back from last week, that met the weekly goal, plus this week once it has met it.
 * This week not met yet does not break the streak: it is still going.
 */
export function streakWeeks(practiceDays: ReadonlySet<Day>, today: Day): number {
  const goal = POLICY.week.goalDays;
  const countIn = (monday: Day) =>
    Array.from({ length: 7 }, (_, index) => addDays(monday, index)).filter((day) => practiceDays.has(day)).length;
  const thisMonday = weekStart(today);
  let streak = countIn(thisMonday) >= goal ? 1 : 0;
  let monday = addDays(thisMonday, -7);
  while (countIn(monday) >= goal) {
    streak += 1;
    monday = addDays(monday, -7);
  }
  return streak;
}

/**
 * The longest run of weeks in a row that met the weekly goal, in all the learner's history, this week included once it
 * has met it (the record shown beside the current series on the milestones page).
 */
export function longestStreakWeeks(practiceDays: ReadonlySet<Day>, today: Day): number {
  if (practiceDays.size === 0) return 0;
  const goal = POLICY.week.goalDays;
  const perWeek = new Map<Day, number>();
  for (const day of practiceDays) perWeek.set(weekStart(day), (perWeek.get(weekStart(day)) ?? 0) + 1);
  const thisMonday = weekStart(today);
  let best = 0;
  let run = 0;
  for (let monday = [...perWeek.keys()].sort()[0] as Day; monday <= thisMonday; monday = addDays(monday, 7)) {
    run = (perWeek.get(monday) ?? 0) >= goal ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** The most practice days any single week holds (Monday to Sunday): what "full week" reads. */
export function bestWeekDays(practiceDays: ReadonlySet<Day>): number {
  const perWeek = new Map<Day, number>();
  for (const day of practiceDays) perWeek.set(weekStart(day), (perWeek.get(weekStart(day)) ?? 0) + 1);
  return Math.max(0, ...perWeek.values());
}
