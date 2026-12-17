import type { LearningPath } from "@pylab/contracts";
import type { Curriculum } from "@pylab/curriculum";
import { lessonPages, type PathCurriculum, type PathStep, pathMap, type StepPlace } from "@pylab/paths";
import { POLICY } from "./config.ts";

export * from "./ai-track.ts";
export { POLICY } from "./config.ts";
export * from "./milestones.ts";
export * from "./training.ts";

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
export function nextStep(curriculum: PathCurriculum, path: LearningPath, lessons: readonly LessonRecord[]): NextStep {
  const completed = new Set(lessons.filter((lesson) => lesson.completedAt).map((lesson) => lesson.lessonId));
  const map = pathMap(curriculum, path, completed);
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

/** How close the learner is to the level-up exam (US-13): the path's "can do" objectives and modules finished. */
export interface ExamReadiness {
  /**
   * The path's objectives backed by server-verified results (PRD Decisions 6): `covered` counts only those whose
   * evidence is met by attempts the server graded (services `getExamEvidence`), never by a lesson step passed.
   */
  readonly objectives: { readonly covered: number; readonly total: number };
  readonly modules: { readonly done: number; readonly total: number };
  /** The exam opens: every module of the band finished. */
  readonly ready: boolean;
}

function modulesOf(curriculum: PathCurriculum, path: LearningPath, lessons: readonly LessonRecord[]) {
  const completed = new Set(lessons.filter((lesson) => lesson.completedAt).map((lesson) => lesson.lessonId));
  const map = pathMap(curriculum, path, completed);
  const done = map.modules.filter((entry) => entry.status === "done").length;
  return { map, done, ready: map.modules.length > 0 && done === map.modules.length };
}

/**
 * Rule 4, exam readiness (US-13): the exam opens only when every module of the band is finished, so nobody sits it
 * too early. How ready the learner is reads only the objectives in `verified`, those whose evidence server-graded
 * attempts meet (PRD Decisions 6): a step passed with a browser-graded check, a wrong closed answer or the solution
 * shown finishes the lesson but backs no objective. A path with no lessons yet is never ready.
 */
export function examReadiness(
  curriculum: PathCurriculum,
  path: LearningPath,
  lessons: readonly LessonRecord[],
  verified: ReadonlySet<string>,
): ExamReadiness {
  const { map, done, ready } = modulesOf(curriculum, path, lessons);
  const objectives = new Set(map.modules.flatMap(({ steps }) => steps.flatMap(({ step }) => step.objectives)));
  return {
    objectives: { covered: [...objectives].filter((id) => verified.has(id)).length, total: objectives.size },
    modules: { done, total: map.modules.length },
    ready,
  };
}

/** Rule 4 as a yes or no: the exam is open once every module of the band is finished. */
export function examReady(curriculum: PathCurriculum, path: LearningPath, lessons: readonly LessonRecord[]): boolean {
  return modulesOf(curriculum, path, lessons).ready;
}

// ── Rule 2: the review mix ──────────────────────────────────────────────────────────────────────────────────────

/** A review card as the policy reads it: the lesson it was born from and when FSRS (@pylab/review) asks it again. */
export interface ScheduledCard {
  readonly lessonId: string;
  readonly dueAt: Date;
}

export interface ReviewCard {
  /** The lesson whose concept the card asks about. */
  readonly lessonId: string;
  /** Whole days past its due date (0: due today). */
  readonly overdueDays: number;
}

const DAY_MS = 86_400_000;

/**
 * The 2-minute review before the lesson: the cards FSRS says are due, the most overdue first (the closest to being
 * forgotten), at most `POLICY.review.maxCards` a day: `reviewedToday` cards already reviewed today take their place,
 * so a backlog (lessons finished before the review existed, a week away) never holds every visit to the lesson back.
 * The rest stay due for the next day. Empty on the first day (no lesson finished, no card).
 */
export function reviewMix(
  curriculum: Pick<Curriculum, "getLesson">,
  cards: readonly ScheduledCard[],
  now: Date,
  reviewedToday = 0,
): ReviewCard[] {
  return cards
    .filter((card) => card.dueAt.getTime() <= now.getTime() && curriculum.getLesson(card.lessonId))
    .map((card) => ({
      lessonId: card.lessonId,
      overdueDays: Math.floor((now.getTime() - card.dueAt.getTime()) / DAY_MS),
      dueAt: card.dueAt.getTime(),
    }))
    .sort((a, b) => a.dueAt - b.dueAt || a.lessonId.localeCompare(b.lessonId))
    .slice(0, Math.max(0, POLICY.review.maxCards - reviewedToday))
    .map(({ lessonId, overdueDays }) => ({ lessonId, overdueDays }));
}

/**
 * When the next cards come, for the empty review (C6-empty: "the next cards arrive tomorrow, 3 in all"): the first
 * day with a card due after now, and how many cards are due that day. Null when there is no card to come.
 */
export function upcomingReview(
  curriculum: Pick<Curriculum, "getLesson">,
  cards: readonly ScheduledCard[],
  now: Date,
  timeZone: string,
): { readonly day: Day; readonly cards: number } | null {
  const later = cards.filter((card) => card.dueAt.getTime() > now.getTime() && curriculum.getLesson(card.lessonId));
  if (later.length === 0) return null;
  const day = later.map((card) => dayOf(card.dueAt, timeZone)).sort()[0] as Day;
  return { day, cards: later.filter((card) => dayOf(card.dueAt, timeZone) === day).length };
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
