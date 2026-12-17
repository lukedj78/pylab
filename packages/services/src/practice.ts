import { type AiRecording, aiModuleIdSchema, type LearningPath, type Track } from "@pylab/contracts";
import {
  type Curriculum,
  DOC_REFS,
  type DocRef,
  type Item,
  type Localized,
  type RunnableExample,
  visibleTests,
} from "@pylab/curriculum";
import {
  codeSubmissionRepository,
  type Db,
  getDb,
  itemAnswerRepository,
  type LessonProgressRow,
  lessonProgressRepository,
  practiceHistoryRepository,
  profileRepository,
  trackProgressRepository,
} from "@pylab/db";
import { examAttempts, itemsSummary, type ObjectiveRecord, objectiveRecords } from "@pylab/learner-model";
import { aiPlaceOf, isProject, type LessonPage, lessonPages, type PathStep, pathOfStep, placeOf } from "@pylab/paths";
import {
  canOpenAiTrack,
  dayOf,
  type LessonRecord,
  type NextStep,
  nextStep,
  streakWeeks,
  type WeekProgress,
  type WeekSummary,
  weekHistory,
  weekProgress,
} from "@pylab/progress-policy";
import type { PublicRunResult, RunResult, SandboxRunner } from "@pylab/sandbox";
import { toPublicResult } from "@pylab/sandbox";
import { trackProductEvent } from "./analytics.ts";
import { type ContentOptions, loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import { earnMilestones } from "./milestones.ts";
import { loadReviewCards, todaysReview } from "./review-cards.ts";
import { gradingRequest, serverRunner } from "./sandbox.ts";
import { consumeDailyQuota, DailyLimitError, type QuotaOptions } from "./usage-limits.ts";

/**
 * Daily practice (PRD US-7, US-8): Today, the lesson flow, and every graded attempt in it. The pages only ever reach
 * the database and the sandbox through here, for the signed-in learner. What leaves for the browser never holds an
 * answer key, a reference solution or a hidden test (PRD §Sandbox: hidden tests never reach the browser).
 */

export type PracticeOptions = ContentOptions & { now?: Date; timeZone?: string };

/** Italian learners first: days and weeks are counted in Rome's time until a profile setting exists. */
export const DEFAULT_TIME_ZONE = "Europe/Rome";

const DAYS_OF_HISTORY = 7 * 12;

export class PracticeError extends Error {
  override name = "PracticeError";
  constructor(
    /** `conflict`: an answer to an item the page no longer shows (an old tab, a double click). */
    readonly code: "not_found" | "not_reachable" | "bad_request" | "conflict",
    message: string,
  ) {
    super(message);
  }
}

const recordsOf = (rows: readonly LessonProgressRow[]): LessonRecord[] =>
  rows.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt }));

// ── Today ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface TodayOverview {
  /** No path yet: the first-access state (C1-empty). */
  readonly path: LearningPath | null;
  readonly band: string | null;
  readonly completed: readonly string[];
  readonly next: NextStep | null;
  readonly week: WeekProgress;
  /** The last eight weeks, oldest first (Week History). */
  readonly weekHistory: readonly WeekSummary[];
  readonly streakWeeks: number;
  /** Cards due in the 2-minute review before the lesson (FSRS, at most five). */
  readonly reviewCards: number;
  readonly lastResult: {
    readonly lessonId: string;
    readonly firstTry: number;
    readonly solved: number;
    readonly total: number;
  } | null;
}

/** Everything Today (C1) shows, from the stored progress and the rules of @pylab/progress-policy. */
export async function getTodayOverview(learner: Learner, options: PracticeOptions = {}): Promise<TodayOverview> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const curriculum = await loadCurriculum({ ...options, db });
  const [profile, rows, outcomes, last] = await Promise.all([
    profileRepository.get(db, learner.userId),
    lessonProgressRepository.list(db, learner.userId),
    practiceHistoryRepository.outcomesSince(db, learner.userId, new Date(now.getTime() - DAYS_OF_HISTORY * 86_400_000)),
    practiceHistoryRepository.lastCompleted(db, learner.userId),
  ]);
  const records = recordsOf(rows);
  const cards = await loadReviewCards(curriculum, db, learner.userId, rows);
  const today = dayOf(now, timeZone);
  const practiceDays = new Set([
    ...outcomes.filter((outcome) => outcome.context === "practice").map((outcome) => dayOf(outcome.at, timeZone)),
    ...records.flatMap((record) => (record.completedAt ? [dayOf(record.completedAt, timeZone)] : [])),
  ]);
  const path = profile?.currentPath ?? null;
  let lastResult: TodayOverview["lastResult"] = null;
  if (last) {
    // The last lesson finished, on either track (an AI lesson counts like a Python one).
    const step = curriculum.getLesson(last.lessonId);
    if (step) {
      const itemIds = lessonPages(step).flatMap((page) => (page.kind === "item" ? [page.itemId] : []));
      const summary = itemsSummary(itemIds, outcomes, new Set(last.solutionShown));
      lastResult = {
        lessonId: last.lessonId,
        firstTry: summary.firstTry,
        solved: summary.solved,
        total: summary.total,
      };
    }
  }
  return {
    path,
    band: profile?.overallBand ?? null,
    completed: records.filter((record) => record.completedAt).map((record) => record.lessonId),
    next: path ? nextStep(curriculum, path, records) : null,
    week: weekProgress(practiceDays, today),
    weekHistory: weekHistory(practiceDays, today),
    streakWeeks: streakWeeks(practiceDays, today),
    reviewCards: (await todaysReview(curriculum, db, learner.userId, cards, now, timeZone)).length,
    lastResult,
  };
}

/**
 * What counts towards the level-up exam (PRD Decisions 6): the learner model read from the attempts the server graded.
 * A browser report is never a pass (only failures are stored from it), so every solved item rests on a server run;
 * the filter only leaves out passes stored before that rule, and items whose solution was shown.
 */
export async function getExamEvidence(learner: Learner, options: PracticeOptions = {}): Promise<ObjectiveRecord[]> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const [rows, outcomes] = await Promise.all([
    lessonProgressRepository.list(db, learner.userId),
    practiceHistoryRepository.outcomesSince(db, learner.userId, new Date(0)),
  ]);
  const solutionShown = new Set(rows.flatMap((row) => row.solutionShown));
  return objectiveRecords(curriculum, examAttempts(outcomes), solutionShown);
}

/** "Parto da P1" on the first-access state: the learner skips the placement test and starts the P1 → P2 path. */
export async function startPath(learner: Learner, path: LearningPath = "P1_P2", options: PracticeOptions = {}) {
  const db = options.db ?? getDb();
  const profile = await profileRepository.get(db, learner.userId);
  // Never moves a learner off a path they are on: changing path asks first (D2, another screen).
  if (profile?.currentPath) return profile.currentPath;
  return (await profileRepository.upsert(db, learner.userId, { currentPath: path })).currentPath;
}

// ── The lesson ──────────────────────────────────────────────────────────────────────────────────────────────────

/** A visible test, as the editor's test panel shows it. Hidden tests are only counted. */
export type ClientTest = { readonly name: string; readonly stdin?: string; readonly stdout: string };

/** An item as the browser may see it: no key, no solution, no hidden test. */
export type ClientItem =
  | {
      readonly id: string;
      readonly kind: "multiple_choice";
      readonly title: Localized;
      readonly prompt: Localized;
      readonly code?: string;
      readonly options: readonly Localized[];
    }
  | {
      readonly id: string;
      readonly kind: "predict_output";
      readonly title: Localized;
      readonly prompt: Localized;
      readonly code: string;
      readonly options: readonly string[];
    }
  | {
      readonly id: string;
      readonly kind: "code_exercise" | "fix_bug" | "complete_line";
      readonly title: Localized;
      readonly prompt: Localized;
      /** What the editor starts with. */
      readonly starter: string;
      readonly tests: readonly ClientTest[];
      readonly hiddenTests: number;
      /** Constructs the code must use (code exercises only): the browser checks them as the server does. */
      readonly requires: readonly string[];
      /** Async or threaded code (#163): "Run" and "Check" go to the server sandbox, never to Pyodide. */
      readonly serverOnly: boolean;
      /**
       * The simulated model's recorded responses (#231), for exercises that call `pylab_ai`: public, the browser runs
       * them; `aiRecordingLeaks` checks they reveal no hidden test and no solution.
       */
      readonly ai: readonly AiRecording[];
    };

export function clientItem(item: Item): ClientItem {
  switch (item.kind) {
    case "multiple_choice":
      return {
        id: item.id,
        kind: item.kind,
        title: item.title,
        prompt: item.prompt,
        code: item.code,
        options: item.options,
      };
    case "predict_output":
      return {
        id: item.id,
        kind: item.kind,
        title: item.title,
        prompt: item.prompt,
        code: item.code,
        options: item.options,
      };
    default: {
      const tests = visibleTests(item);
      const starter =
        item.kind === "code_exercise" ? item.starter : item.kind === "fix_bug" ? item.code : item.template;
      return {
        id: item.id,
        kind: item.kind,
        title: item.title,
        prompt: item.prompt,
        starter,
        tests,
        hiddenTests: item.tests.length - tests.length,
        requires: item.kind === "code_exercise" ? (item.requires ?? []) : [],
        serverOnly: item.runner === "server",
        ai: item.ai ?? [],
      };
    }
  }
}

export type ClientPage =
  | { readonly kind: "concept" }
  | {
      readonly kind: "item";
      readonly phase: Extract<LessonPage, { kind: "item" }>["phase"];
      readonly number: number;
      readonly item: ClientItem;
    };

export interface LessonView {
  readonly id: string;
  /** The Python ladder or the AI track (#13). */
  readonly track: Track;
  /** The Python path the lesson is on; null on the AI track. */
  readonly path: LearningPath | null;
  readonly title: Localized;
  readonly minutes: number;
  readonly module: { readonly id: string; readonly title: Localized; readonly position: number; readonly of: number };
  readonly project: boolean;
  /** The concept: its text and runnable example; a project's brief has no example. */
  readonly concept: { readonly text: Localized; readonly example: RunnableExample | null };
  readonly remember: Localized;
  /** Official documentation for what the lesson introduces; the page picks the learner's language (`docUrl`). */
  readonly docRefs: readonly DocRef[];
  readonly pages: readonly ClientPage[];
  readonly progress: {
    readonly step: number;
    readonly completed: boolean;
    /** Items passed (or answered, for closed items), so the outline can tick them. */
    readonly resolved: readonly string[];
    readonly solutionShown: readonly string[];
    readonly hints: Readonly<Record<string, number>>;
  };
}

export interface StepOf {
  step: PathStep;
  track: Track;
  path: LearningPath | null;
  position: number;
  of: number;
  module: { id: string; title: Localized };
}

/** A lesson or project of either track: a Python path's, or the AI track's (#13). */
function stepOf(curriculum: Curriculum, lessonId: string): StepOf {
  const path = pathOfStep(curriculum, lessonId);
  const place = path ? placeOf(curriculum, path, lessonId) : null;
  if (path && place) {
    return { step: place.step, track: "python", path, position: place.position, of: place.of, module: place.module };
  }
  const ai = aiPlaceOf(curriculum, lessonId);
  if (!ai) throw new PracticeError("not_found", `no lesson ${lessonId}`);
  return { step: ai.step, track: "ai", path: null, position: ai.position, of: ai.of, module: ai.module };
}

/**
 * A step the learner may work on: any Python step (the ladder is free to browse), an AI step only once the track is
 * open, after the P3 exam (#13). The AI track's lessons are published module by module, so a step that exists is out.
 */
export async function openStepOf(db: Db, learner: Learner, curriculum: Curriculum, lessonId: string): Promise<StepOf> {
  const found = stepOf(curriculum, lessonId);
  if (found.track === "ai") {
    const profile = await profileRepository.get(db, learner.userId);
    if (!canOpenAiTrack(profile?.earnedBand)) {
      throw new PracticeError("not_reachable", "the AI track opens after the P3 exam");
    }
  }
  return found;
}

function itemOrThrow(curriculum: Curriculum, itemId: string): Item {
  const item = curriculum.getItem(itemId);
  if (!item) throw new PracticeError("not_found", `no item ${itemId}`);
  return item;
}

async function resolvedItems(db: Db, learner: Learner, itemIds: readonly string[]) {
  const status = await practiceHistoryRepository.itemStatus(db, learner.userId, itemIds);
  return new Set([...status.passed, ...status.answered]);
}

/**
 * The learner opened a lesson of the AI track (from N4, Percorso or Today): the track's `opened` moment, stored the first
 * time only, and `track_opened` goes out with the call that stored it (#21). Called by the lesson once it is on screen,
 * never while the page is drawn: a link's prefetch draws the page without the learner opening anything. True when this
 * call opened the track; a Python lesson opens nothing.
 */
export async function openTrackLesson(
  learner: Learner,
  lessonId: string,
  options: PracticeOptions = {},
): Promise<boolean> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const { step, track } = await openStepOf(db, learner, curriculum, lessonId);
  if (track !== "ai") return false;
  if (!(await trackProgressRepository.markOpened(db, learner.userId, "ai", options.now))) return false;
  await trackProductEvent("track_opened", learner.userId, { track: "ai", lessonId: step.id });
  return true;
}

/** The lesson page's data for the learner, with where they are in it. */
export async function getLessonView(
  learner: Learner,
  lessonId: string,
  options: PracticeOptions = {},
): Promise<LessonView> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  // Reading only: the page is also drawn for a prefetched link, which must not open the AI track (`openTrackLesson`).
  const { step, track, path, position, of, module } = await openStepOf(db, learner, curriculum, lessonId);
  const pages = lessonPages(step);
  const itemIds = pages.flatMap((page) => (page.kind === "item" ? [page.itemId] : []));
  const [row, resolved] = await Promise.all([
    lessonProgressRepository.get(db, learner.userId, lessonId),
    resolvedItems(db, learner, itemIds),
  ]);
  return {
    id: step.id,
    track,
    path,
    title: step.title,
    minutes: step.minutes,
    module: { id: module.id, title: module.title, position, of },
    project: isProject(step),
    concept: isProject(step)
      ? { text: step.brief, example: null }
      : { text: step.discover.text, example: step.discover.example },
    remember: step.remember,
    docRefs: isProject(step) ? [] : step.introduces.flatMap((construct) => DOC_REFS[construct] ?? []),
    pages: pages.map((page) =>
      page.kind === "concept"
        ? page
        : {
            kind: "item",
            phase: page.phase,
            number: page.number,
            item: clientItem(itemOrThrow(curriculum, page.itemId)),
          },
    ),
    progress: {
      step: Math.min(row?.step ?? 0, pages.length - 1),
      completed: Boolean(row?.completedAt),
      resolved: itemIds.filter((id) => resolved.has(id)),
      solutionShown: row?.solutionShown ?? [],
      hints: row?.hints ?? {},
    },
  };
}

/** An item of a lesson the learner may work on (an AI lesson only once the track is open), and where it sits. */
async function itemIndexIn(
  db: Db,
  learner: Learner,
  curriculum: Curriculum,
  lessonId: string,
  itemId: string,
): Promise<{ pages: readonly LessonPage[]; index: number }> {
  const { step } = await openStepOf(db, learner, curriculum, lessonId);
  const pages = lessonPages(step);
  const index = pages.findIndex((page) => page.kind === "item" && page.itemId === itemId);
  if (index === -1) throw new PracticeError("not_found", `item ${itemId} is not in lesson ${lessonId}`);
  return { pages, index };
}

/**
 * Moves to a page of the lesson. Linear: the next page opens once the current item is passed, answered (closed
 * items), or its solution was shown. Going back is always allowed and changes nothing. Past the last page the lesson
 * is finished.
 */
export async function advanceLesson(
  learner: Learner,
  lessonId: string,
  toStep: number,
  options: PracticeOptions = {},
): Promise<{ step: number; completed: boolean; newMilestones: readonly string[] }> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const place = await openStepOf(db, learner, curriculum, lessonId);
  const { step } = place;
  const pages = lessonPages(step);
  if (!Number.isInteger(toStep) || toStep < 0 || toStep > pages.length) {
    throw new PracticeError("bad_request", "no such step");
  }
  const row = await lessonProgressRepository.get(db, learner.userId, lessonId);
  const reached = row?.step ?? 0;
  if (toStep <= reached && toStep < pages.length) {
    const opened = row ?? (await lessonProgressRepository.advance(db, learner.userId, lessonId, 0, false, options.now));
    return { step: toStep, completed: Boolean(opened.completedAt), newMilestones: [] };
  }
  if (toStep > reached + 1) throw new PracticeError("not_reachable", "finish the current step first");
  const current = pages[reached];
  if (current?.kind === "item") {
    const resolved = await resolvedItems(db, learner, [current.itemId]);
    const shown = row?.solutionShown.includes(current.itemId) ?? false;
    if (!resolved.has(current.itemId) && !shown)
      throw new PracticeError("not_reachable", "finish the current step first");
  }
  const complete = toStep === pages.length;
  const now = options.now ?? new Date();
  const saved = await lessonProgressRepository.advance(
    db,
    learner.userId,
    lessonId,
    Math.min(toStep, pages.length - 1),
    complete,
    now,
  );
  // The first completion of a lesson ends a session: the event the beta is measured on (activation when it is the first).
  // Decided by what was stored: two calls at once both read an open lesson, only the one that stamped it fires.
  if (complete && saved.completedAt?.getTime() === now.getTime()) {
    await trackSessionCompleted(db, learner, saved, now);
    if (place.track === "ai") await trackAiLessonCompleted(learner, place, saved, now);
  }
  return {
    step: Math.min(toStep, pages.length - 1),
    completed: Boolean(saved.completedAt),
    newMilestones: complete ? await earnMilestones(learner, options) : [],
  };
}

/** A session is longer than a sitting when the learner left and came back: the time counted stops at three hours. */
const SESSION_SECONDS_MAX = 3 * 3600;

/** `session_completed`: ids and counts only. `first` is the learner's first finished lesson, the activation event (PRD). */
async function trackSessionCompleted(db: Db, learner: Learner, saved: LessonProgressRow, now: Date) {
  // Never in the way of the learner finishing: the lesson is already stored.
  try {
    const rows = await lessonProgressRepository.list(db, learner.userId);
    const first = !rows.some((other) => other.lessonId !== saved.lessonId && other.completedAt);
    const seconds = Math.min(
      SESSION_SECONDS_MAX,
      Math.max(0, Math.round((now.getTime() - saved.startedAt.getTime()) / 1000)),
    );
    await trackProductEvent("session_completed", learner.userId, { sessionId: saved.lessonId, seconds, first });
  } catch {
    console.warn("[analytics] session_completed was not recorded");
  }
}

/** `ai_lesson_completed` (#21): the first completion of a lesson or project of the AI track; ids and counts only. */
async function trackAiLessonCompleted(learner: Learner, place: StepOf, saved: LessonProgressRow, now: Date) {
  const moduleId = aiModuleIdSchema.safeParse(place.module.id);
  if (!moduleId.success) return;
  const seconds = Math.min(
    SESSION_SECONDS_MAX,
    Math.max(0, Math.round((now.getTime() - saved.startedAt.getTime()) / 1000)),
  );
  await trackProductEvent("ai_lesson_completed", learner.userId, {
    lessonId: place.step.id,
    moduleId: moduleId.data,
    position: place.position,
    of: place.of,
    project: isProject(place.step),
    seconds,
  });
}

/** The answer to a closed item, checked against the key on the server. */
export async function answerClosedItem(
  learner: Learner,
  input: { lessonId: string; itemId: string; choice: number },
  options: PracticeOptions = {},
): Promise<{ correct: boolean; answer: number; rationale: Localized; newMilestones: readonly string[] }> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  await itemIndexIn(db, learner, curriculum, input.lessonId, input.itemId);
  const item = itemOrThrow(curriculum, input.itemId);
  if (item.kind !== "multiple_choice" && item.kind !== "predict_output") {
    throw new PracticeError("bad_request", "not a closed item");
  }
  if (!Number.isInteger(input.choice) || input.choice < 0 || input.choice > 3) {
    throw new PracticeError("bad_request", "choice out of range");
  }
  const correct = input.choice === item.answer;
  await itemAnswerRepository.record(db, learner.userId, {
    itemId: item.id,
    context: "practice",
    choice: input.choice,
    correct,
  });
  await trackProductEvent("exercise_submitted", learner.userId, {
    itemId: item.id,
    kind: item.kind,
    passed: correct,
    testsPassed: correct ? 1 : 0,
    testsTotal: 1,
    context: "practice",
  });
  return {
    correct,
    answer: item.answer,
    rationale: item.rationale,
    newMilestones: await earnMilestones(learner, options),
  };
}

/** What the browser reports after running the visible tests with Pyodide. */
export type BrowserRun = {
  readonly results: readonly { name: string; passed: boolean }[];
  /** The exception type when the code did not run to the end (SyntaxError, TimeoutError…), else null. */
  readonly errorKind: string | null;
  readonly durationMs?: number;
  /** Required constructs the code does not use, as the browser sandbox found them. */
  readonly missing?: readonly string[];
};

export type CheckOutcome = {
  readonly passed: boolean;
  /** Visible tests by name, then hidden ones as "hidden" (never their content). */
  readonly tests: readonly { name: string; passed: boolean; hidden: boolean }[];
  readonly passedCount: number;
  readonly total: number;
  /** Constructs the item requires that the code does not use: never passed while any is missing. */
  readonly missing: readonly string[];
  /** Where the verdict was decided. */
  readonly runner: "browser" | "server";
  /** The server run's public result, when the server ran the code (its error, its output). */
  readonly server: PublicRunResult | null;
  /** Milestones this attempt just earned (PRD Decisions 6), for the toast. */
  readonly newMilestones: readonly string[];
};

function codeItem(item: Item) {
  if (item.kind === "multiple_choice" || item.kind === "predict_output") {
    throw new PracticeError("bad_request", "not a code item");
  }
  return item;
}

export type CheckOptions = PracticeOptions & QuotaOptions & { runner?: SandboxRunner };

/**
 * "Check" on a code item (PRD US-8, Decisions 6). The browser has run the visible tests with Pyodide and reports them:
 * an instant preview. A failed visible test decides on its own (the code is wrong whatever the hidden tests say, and
 * forging a failure only hurts the learner). When every visible test passed, or the report is missing or incomplete,
 * the server runs every test in its sandbox and only that run can record the item as solved: no browser report ever
 * does, so no result can be forged. A server-only item (async or threaded code, #163) always goes to the server. Right
 * only when every test is green; a model never decides. Stored in code_submissions, with `exercise_submitted`.
 */
export async function checkPracticeCode(
  learner: Learner,
  input: { lessonId: string; itemId: string; code: string; browser: BrowserRun | null },
  options: CheckOptions = {},
): Promise<CheckOutcome> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  await itemIndexIn(db, learner, curriculum, input.lessonId, input.itemId);
  const item = codeItem(itemOrThrow(curriculum, input.itemId));
  if (input.code.length > 100_000) throw new PracticeError("bad_request", "code too long");
  const visible = visibleTests(item);

  let outcome: Omit<CheckOutcome, "newMilestones">;
  // A server-only item (#163) is always graded on the server: a browser run of it cannot be trusted.
  const browser = item.runner === "server" ? null : input.browser;
  const required: readonly string[] = item.kind === "code_exercise" ? (item.requires ?? []) : [];
  const reportedMissing = browser && Array.isArray(browser.missing) ? (browser.missing as unknown[]) : null;
  // A report without the requires check (an older page) cannot decide an item that requires constructs.
  const browserComplete =
    browser !== null &&
    visible.every((test) => browser.results.some((result) => result.name === test.name)) &&
    (required.length === 0 || reportedMissing !== null);
  // Only names the item requires: the report comes from the browser.
  const browserMissing = required.filter((name) => reportedMissing?.includes(name));
  const browserFailed =
    browserComplete &&
    (browser.errorKind !== null || browser.results.some((result) => !result.passed) || browserMissing.length > 0);

  if (browser && browserComplete && browserFailed) {
    const results = visible.map((test) => ({
      name: test.name,
      passed: browser.results.find((result) => result.name === test.name)?.passed === true && !browser.errorKind,
    }));
    await codeSubmissionRepository.record(db, learner.userId, {
      itemId: item.id,
      context: "practice",
      runner: "browser",
      code: input.code,
      results,
      durationMs: browser.durationMs ?? null,
      errorKind: browser.errorKind,
      missing: browserMissing,
      itemVersion: curriculum.versionOf(item.id) ?? null,
    });
    const tests = results.map((result) => ({ ...result, hidden: false }));
    const passedCount = tests.filter((test) => test.passed).length;
    outcome = {
      // Only a failure is recorded from the browser: a browser report can never mark an item as solved.
      passed: false,
      tests,
      passedCount,
      total: tests.length,
      missing: browserMissing,
      runner: "browser",
      server: null,
    };
  } else {
    // The server decides: every visible test passed in the browser (the preview is not a verdict), or there is no
    // trustworthy browser run (Python could not start in the browser, X7).
    const quota = await consumeDailyQuota(learner, "server_run", { ...options, db });
    if (!quota.allowed) throw new DailyLimitError("server_run", quota.limit);
    const runner = options.runner ?? serverRunner();
    const result: RunResult = await runner.run(gradingRequest(item, input.code));
    const hiddenNames = new Set(item.tests.filter((test) => test.hidden).map((test) => test.name));
    const results = item.tests.map((test) => ({
      name: test.name,
      passed: result.tests.find((run) => run.name === test.name)?.passed === true,
    }));
    const errorKind = result.status === "ok" ? null : (result.error?.type ?? statusError(result.status));
    await codeSubmissionRepository.record(db, learner.userId, {
      itemId: item.id,
      context: "practice",
      runner: "server",
      code: input.code,
      results,
      durationMs: result.durationMs,
      errorKind,
      missing: result.missing,
      itemVersion: curriculum.versionOf(item.id) ?? null,
    });
    // Hidden tests are named only as hidden, in order: their names can hint at their inputs.
    const tests = results.map((test) =>
      hiddenNames.has(test.name) ? { name: "hidden", passed: test.passed, hidden: true } : { ...test, hidden: false },
    );
    const passedCount = tests.filter((test) => test.passed).length;
    const server = toPublicResult(result);
    outcome = {
      passed: result.allPassed && passedCount === tests.length && result.missing.length === 0,
      tests,
      passedCount,
      total: tests.length,
      missing: result.missing,
      runner: "server",
      // The output of runs on hidden inputs stays on the server too.
      server: { ...server, stdout: "", tests: tests.map(({ name, passed }) => ({ name, passed })) },
    };
  }
  await trackProductEvent("exercise_submitted", learner.userId, {
    itemId: item.id,
    kind: item.kind,
    passed: outcome.passed,
    testsPassed: outcome.passedCount,
    testsTotal: outcome.total,
    context: "practice",
  });
  return { ...outcome, newMilestones: await earnMilestones(learner, options) };
}

/** A run that did not finish, as `code_submissions.error_kind` names it. */
export function statusError(status: RunResult["status"]): string {
  return status === "timeout" ? "TimeoutError" : status === "memory" ? "MemoryError" : "RunnerError";
}

/**
 * "Run" on the server, when Python cannot start in the browser (X7, "Continue on the server"): the learner's code
 * with the example's or the item's first visible input, no tests. Counted against the daily server-run cap.
 */
export async function runOnServer(
  learner: Learner,
  input: { code: string; stdin?: string; ai?: readonly AiRecording[] },
  options: CheckOptions = {},
): Promise<PublicRunResult> {
  const db = options.db ?? getDb();
  if (input.code.length > 100_000) throw new PracticeError("bad_request", "code too long");
  const quota = await consumeDailyQuota(learner, "server_run", { ...options, db });
  if (!quota.allowed) throw new DailyLimitError("server_run", quota.limit);
  const runner = options.runner ?? serverRunner();
  // The recordings come from the page (public content, as the browser has them): the sandbox validates their shape,
  // and a run on the server is never graded.
  const ai = input.ai?.length ? [...input.ai] : undefined;
  return toPublicResult(await runner.run({ code: input.code, stdin: input.stdin, ai }));
}

/** The learner's profile (band, path), or null before the first choice. */
export async function getProfile(learner: Learner, options: PracticeOptions = {}) {
  return profileRepository.get(options.db ?? getDb(), learner.userId);
}
