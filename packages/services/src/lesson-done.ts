import type { Localized } from "@pylab/curriculum";
import { codeSubmissionRepository, getDb, lessonProgressRepository, practiceHistoryRepository } from "@pylab/db";
import { itemsSummary } from "@pylab/learner-model";
import { isProject, lessonPages, moduleSteps, pathOfStep, placeOf } from "@pylab/paths";
import { dayOf, type NextStep, nextStep, type WeekProgress, weekProgress } from "@pylab/progress-policy";
import { loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import { DEFAULT_TIME_ZONE, type PracticeOptions } from "./practice.ts";
import { loadReviewCards } from "./review-cards.ts";

/** The end of a lesson (board C5): what to remember, what went wrong, where the module stands, and what is next. */
export interface LessonDone {
  readonly lesson: { readonly id: string; readonly title: Localized; readonly position: number; readonly of: number };
  readonly module: { readonly id: string; readonly title: Localized };
  /** Exercises solved without the solution shown, out of the lesson's exercises (practice and check). */
  readonly exercises: { readonly solved: number; readonly total: number };
  readonly helpsUsed: number;
  readonly minutes: number;
  /** "Da ricordare": the lesson's one thing, in the curriculum's own words. */
  readonly remember: Localized;
  /** "L'errore di oggi": the first code exercise of the lesson that failed before it passed, as it was and as it ended. */
  readonly mistake: { readonly itemId: string; readonly before: string; readonly after: string } | null;
  /** Whole days (by the learner's calendar) until this lesson comes back in the review; null when it has no card. */
  readonly reviewInDays: number | null;
  /** Lessons of the module finished, and the next step of the path. */
  readonly moduleProgress: { readonly done: number; readonly of: number };
  readonly next: NextStep;
  /** This week's practice, already counting this lesson. */
  readonly week: WeekProgress;
}

/** A lesson that was sat for longer than this was left open in between: the time shown stops here. */
const MINUTES_MAX = 180;

/**
 * The summary of a finished lesson, or null when it is not finished (the page sends the learner back to the lesson)
 * or is a mini-project (its end is the module's, board G4). Counted and read, never generated.
 */
export async function getLessonDone(
  learner: Learner,
  lessonId: string,
  options: PracticeOptions = {},
): Promise<LessonDone | null> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const path = pathOfStep(curriculum, lessonId);
  const place = path ? placeOf(curriculum, path, lessonId) : null;
  if (!path || !place || isProject(place.step)) return null;
  const rows = await lessonProgressRepository.list(db, learner.userId);
  const row = rows.find((entry) => entry.lessonId === lessonId);
  if (!row?.completedAt) return null;
  const itemIds = lessonPages(place.step).flatMap((page) => (page.kind === "item" ? [page.itemId] : []));
  const exerciseIds = lessonPages(place.step).flatMap((page) =>
    page.kind === "item" && page.phase !== "project" ? [page.itemId] : [],
  );
  const outcomes = await practiceHistoryRepository.outcomesSince(db, learner.userId, new Date(0));
  const shown = new Set(row.solutionShown);
  const summary = itemsSummary(exerciseIds, outcomes, shown);

  let mistake: LessonDone["mistake"] = null;
  for (const itemId of itemIds) {
    const kind = curriculum.getItem(itemId)?.kind;
    if (!kind || kind === "multiple_choice" || kind === "predict_output" || shown.has(itemId)) continue;
    const runs = (await codeSubmissionRepository.listForItem(db, learner.userId, itemId, 50))
      .filter((run) => run.context === "practice" && run.code !== null)
      .reverse();
    const failed = runs.findIndex((run) => !run.passed);
    const fixed = failed === -1 ? undefined : runs.slice(failed + 1).find((run) => run.passed);
    if (failed !== -1 && fixed?.code && runs[failed]?.code && runs[failed].code !== fixed.code) {
      mistake = { itemId, before: runs[failed].code, after: fixed.code };
      break;
    }
  }

  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const now = options.now ?? new Date();
  const records = rows.map((entry) => ({ lessonId: entry.lessonId, step: entry.step, completedAt: entry.completedAt }));
  const finished = new Set(rows.filter((entry) => entry.completedAt).map((entry) => entry.lessonId));
  const days = new Set([
    ...outcomes.filter((outcome) => outcome.context === "practice").map((outcome) => dayOf(outcome.at, timeZone)),
    ...rows.flatMap((entry) => (entry.completedAt ? [dayOf(entry.completedAt, timeZone)] : [])),
  ]);
  const steps = moduleSteps(place.module);
  const minutes = Math.min(
    MINUTES_MAX,
    Math.max(1, Math.round((row.updatedAt.getTime() - row.startedAt.getTime()) / 60_000)),
  );
  const card = (await loadReviewCards(curriculum, db, learner.userId, rows)).find(
    (entry) => entry.lessonId === lessonId,
  );
  const reviewInDays = card ? daysBetween(dayOf(now, timeZone), dayOf(card.dueAt, timeZone)) : null;
  return {
    lesson: { id: lessonId, title: place.step.title, position: place.position, of: place.of },
    module: { id: place.module.id, title: place.module.title },
    exercises: { solved: summary.solved, total: exerciseIds.length },
    helpsUsed: row.solutionShown.length + Object.values(row.hints).reduce((sum, count) => sum + count, 0),
    minutes,
    remember: place.step.remember,
    mistake,
    reviewInDays,
    moduleProgress: { done: steps.filter((step) => finished.has(step.id)).length, of: steps.length },
    next: nextStep(curriculum, path, records),
    week: weekProgress(days, dayOf(now, timeZone)),
  };
}

/** Calendar days from one `YYYY-MM-DD` to another, never below 0. */
function daysBetween(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000));
}
