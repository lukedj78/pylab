import {
  type AssessmentItem,
  type ItemMemory,
  type PlacementResponse,
  type PlacementResult,
  placementProgress,
  placementResult,
} from "@pylab/assessment";
import { type Band, bandOf, bandSchema, type LearningPath, type Skill } from "@pylab/contracts";
import { type Curriculum, ITEM_KIND_SKILL, type Item } from "@pylab/curriculum";
import {
  codeSubmissionRepository,
  getDb,
  type PlacementAttemptRow,
  PlacementConflictError,
  placementRepository,
  profileRepository,
} from "@pylab/db";
import { nearestPathWithContent, pathForBand, pathHasContent } from "@pylab/paths";
import type { RunResult } from "@pylab/sandbox";
import { trackProductEvent } from "./analytics.ts";
import { loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import {
  type CheckOptions,
  type ClientItem,
  clientItem,
  PracticeError,
  type PracticeOptions,
  statusError,
} from "./practice.ts";
import { gradingRequest, serverRunner } from "./sandbox.ts";
import { consumeDailyQuota, DailyLimitError } from "./usage-limits.ts";

/**
 * The placement test (US-4, boards B1–B3): an adaptive run over the placement bank, one section per skill, scored on
 * the server. The run is a pure function of the stored answers (@pylab/assessment), so pausing is just leaving: the
 * next visit asks the same item. Closed answers are checked against the key here; code is run in the server sandbox
 * against every test, hidden ones included, which never reach the browser. No tutor, no hints.
 */

/** The bank as the engine sees it: id, skill, band, and the options of a closed item. */
const banks = new WeakMap<Curriculum, readonly AssessmentItem[]>();

/** The placement bank of a release, as the engine reads it. Exported for the tests. */
export function placementBank(curriculum: Curriculum): readonly AssessmentItem[] {
  let bank = banks.get(curriculum);
  if (!bank) {
    bank = curriculum.placementItems.map((item) => ({
      id: item.id,
      skill: ITEM_KIND_SKILL[item.kind],
      band: item.band,
      ...(item.kind === "multiple_choice" || item.kind === "predict_output" ? { options: item.options.length } : {}),
    }));
    banks.set(curriculum, bank);
  }
  return bank;
}

const BANDS = bandSchema.options;

/**
 * The band a test puts on the profile: its estimate, never below the band earned by exam. A new test measures progress
 * and is always an estimate; the level earned with the exam's fixed rules is never lowered by it (US-6).
 */
export function placementBand(estimate: Band, earned: Band | null | undefined): Band {
  return earned && BANDS.indexOf(earned) > BANDS.indexOf(estimate) ? earned : estimate;
}

/** Where the learner is, for `placement_completed` (the page's locale). */
type PlacementOptions = PracticeOptions & { locale?: string };

const memoryOf = (attempt: PlacementAttemptRow): ItemMemory => ({
  suspended: new Set(attempt.suspended),
  lastSeen: new Map(),
  recentSince: 0,
});

/** The placement item as the page gets it: never a key, a solution or a hidden test. */
export type PlacementView =
  | { readonly kind: "none" }
  | {
      readonly kind: "item";
      readonly attemptId: string;
      readonly item: ClientItem;
      readonly skill: Skill;
      /** Position in the whole test (1-based) and the most items it can still take. */
      readonly number: number;
      readonly total: number;
      /** Section, 1-based, of four. */
      readonly section: number;
      readonly sections: number;
    }
  | { readonly kind: "done"; readonly attemptId: string };

async function stateOf(learner: Learner, attempt: PlacementAttemptRow, options: PracticeOptions) {
  const db = options.db ?? getDb();
  const rows = await placementRepository.responses(db, learner.userId, attempt.id);
  const responses: PlacementResponse[] = rows.map((row) => ({
    skill: row.skill,
    itemId: row.itemId,
    correct: row.correct,
  }));
  const curriculum = await loadCurriculum({ ...options, db });
  const progress = placementProgress(placementBank(curriculum), attempt.id, responses, {
    memory: memoryOf(attempt),
  });
  return { rows, responses, progress };
}

function itemOrThrow(curriculum: Curriculum, id: string): Item {
  const item = curriculum.getPlacementItem(id);
  if (!item) throw new Error(`placement item ${id} is missing`);
  return item;
}

/**
 * The end of a test: the attempt is marked finished, the overall band goes on the learner's profile (the header's
 * "P2 · estimate") and `placement_completed` is sent, once: only the call that finishes the attempt does the rest.
 */
async function finishAttempt(
  learner: Learner,
  attempt: PlacementAttemptRow,
  responses: readonly PlacementResponse[],
  options: PlacementOptions,
) {
  const db = options.db ?? getDb();
  const finished = await placementRepository.finish(db, learner.userId, attempt.id);
  if (!finished) return;
  const curriculum = await loadCurriculum({ ...options, db });
  const result = placementResult(placementBank(curriculum), responses, { memory: memoryOf(attempt) });
  const profile = await profileRepository.get(db, learner.userId);
  await profileRepository.upsert(db, learner.userId, {
    overallBand: placementBand(result.overall.band, profile?.earnedBand),
  });
  const skills: Partial<Record<Skill, Band>> = {};
  for (const [skill, estimate] of Object.entries(result.skills) as [Skill, (typeof result.skills)[Skill]][]) {
    if (estimate.answered > 0) skills[skill] = bandOf(estimate.score);
  }
  const startedAt = attempt.startedAt.getTime();
  const finishedAt = (finished.finishedAt ?? new Date()).getTime();
  await trackProductEvent("placement_completed", learner.userId, {
    overall: result.overall.band,
    skills,
    duration_seconds: Math.max(0, Math.round((finishedAt - startedAt) / 1000)),
    locale: options.locale ?? "en",
  });
}

/**
 * The learner's open attempt and its state. One whose last answer was stored but whose finish was not (a timeout, a
 * failure between the two writes) is finished here, so it can never hold the learner in a test that asks nothing.
 */
async function openAttempt(learner: Learner, options: PlacementOptions) {
  const db = options.db ?? getDb();
  const open = await placementRepository.open(db, learner.userId);
  if (!open) return null;
  const state = await stateOf(learner, open, { ...options, db });
  if (state.progress.stage.kind === "done") {
    await finishAttempt(learner, open, state.responses, { ...options, db });
    return { attempt: open, state, finished: true as const };
  }
  return { attempt: open, state, finished: false as const };
}

/** B1: whether the learner has a test under way (to resume) or none. */
export async function getPlacementStatus(learner: Learner, options: PlacementOptions = {}) {
  const open = await openAttempt(learner, options);
  if (!open || open.finished) return { open: false as const };
  const { progress } = open.state;
  return { open: true as const, attemptId: open.attempt.id, answered: progress.answered, total: progress.total };
}

/** "Start the test": a new attempt, or the open one (a second tab, a double click). */
export async function startPlacement(learner: Learner, options: PlacementOptions = {}) {
  const db = options.db ?? getDb();
  await openAttempt(learner, { ...options, db });
  // Items suspended for being faulty arrive with the item review (admin); none yet. Fixed for the whole attempt.
  const attempt = await placementRepository.start(db, learner.userId, []);
  return { attemptId: attempt.id };
}

/** B2/B3: the item the open test asks now. */
export async function getPlacementView(learner: Learner, options: PlacementOptions = {}): Promise<PlacementView> {
  const open = await openAttempt(learner, options);
  if (!open) return { kind: "none" };
  const curriculum = await loadCurriculum(options);
  const stage = open.state.progress.stage;
  if (stage.kind === "done") return { kind: "done", attemptId: open.attempt.id };
  const { progress } = open.state;
  return {
    kind: "item",
    attemptId: open.attempt.id,
    item: clientItem(itemOrThrow(curriculum, stage.item.id)),
    skill: stage.skill,
    number: progress.answered + 1,
    total: progress.total,
    section: stage.section,
    sections: stage.sections,
  };
}

export type PlacementAnswer =
  | { readonly attemptId: string; readonly itemId: string; readonly kind: "choice"; readonly choice: number }
  | { readonly attemptId: string; readonly itemId: string; readonly kind: "skip" }
  | { readonly attemptId: string; readonly itemId: string; readonly kind: "code"; readonly code: string };

/**
 * One answer to the item the test asks now. Anything else (an old tab, a forged id) is refused as stale; the right
 * or wrong is never told back during the test. Once the last section stops, the attempt is finished.
 */
export async function answerPlacement(
  learner: Learner,
  answer: PlacementAnswer,
  options: CheckOptions & { locale?: string } = {},
): Promise<{ done: boolean }> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const attempt = await placementRepository.get(db, learner.userId, answer.attemptId);
  if (!attempt || attempt.finishedAt) throw new PracticeError("not_found", "no open placement attempt");
  const { rows, responses, progress } = await stateOf(learner, attempt, { ...options, db });
  const stage = progress.stage;
  if (stage.kind === "done" || stage.item.id !== answer.itemId) throw new PracticeError("conflict", "stale answer");
  const item = itemOrThrow(curriculum, stage.item.id);

  let correct: boolean;
  let choice: number | null = null;
  if (answer.kind === "skip") {
    correct = false;
  } else if (item.kind === "multiple_choice" || item.kind === "predict_output") {
    if (answer.kind !== "choice") throw new PracticeError("bad_request", "a closed item takes a choice");
    if (!Number.isInteger(answer.choice) || answer.choice < 0 || answer.choice >= item.options.length) {
      throw new PracticeError("bad_request", "choice out of range");
    }
    choice = answer.choice;
    correct = answer.choice === item.answer;
  } else {
    if (answer.kind !== "code") throw new PracticeError("bad_request", "a code item takes code");
    if (typeof answer.code !== "string" || answer.code.length > 100_000)
      throw new PracticeError("bad_request", "code too long");
    const quota = await consumeDailyQuota(learner, "server_run", { ...options, db });
    if (!quota.allowed) throw new DailyLimitError("server_run", quota.limit);
    const runner = options.runner ?? serverRunner();
    const result: RunResult = await runner.run(gradingRequest(item, answer.code));
    const results = item.tests.map((test) => ({
      name: test.name,
      passed: result.tests.find((run) => run.name === test.name)?.passed === true,
    }));
    correct = result.allPassed && results.every((test) => test.passed);
    // Another tab answered while this ran: its answer counts, this run is not recorded as a scored submission.
    const now = await placementRepository.responses(db, learner.userId, attempt.id);
    if (now.length !== rows.length) throw new PracticeError("conflict", "stale answer");
    await codeSubmissionRepository.record(db, learner.userId, {
      itemId: item.id,
      context: "placement",
      runner: "server",
      code: answer.code,
      results,
      durationMs: result.durationMs,
      errorKind: result.status === "ok" ? null : (result.error?.type ?? statusError(result.status)),
      missing: result.missing,
      itemVersion: curriculum.versionOf(item.id) ?? null,
    });
    await trackProductEvent("exercise_submitted", learner.userId, {
      itemId: item.id,
      kind: item.kind,
      passed: correct,
      testsPassed: results.filter((test) => test.passed).length,
      testsTotal: results.length,
      context: "placement",
    });
  }

  try {
    await placementRepository.record(db, learner.userId, {
      attemptId: attempt.id,
      position: rows.length,
      skill: stage.skill,
      itemId: item.id,
      choice,
      correct,
    });
  } catch (error) {
    if (error instanceof PlacementConflictError) throw new PracticeError("conflict", "stale answer");
    throw error;
  }
  const after = placementProgress(
    placementBank(curriculum),
    attempt.id,
    [...responses, { skill: stage.skill, itemId: item.id, correct }],
    {
      memory: memoryOf(attempt),
    },
  );
  const done = after.stage.kind === "done";
  if (done) {
    await finishAttempt(learner, attempt, [...responses, { skill: stage.skill, itemId: item.id, correct }], {
      ...options,
      db,
    });
  }
  return { done };
}

/** The estimate of an attempt from its stored answers (the result page, #17, builds on it). */
export async function placementEstimate(
  learner: Learner,
  attemptId: string,
  options: PracticeOptions = {},
): Promise<PlacementResult> {
  const db = options.db ?? getDb();
  const attempt = await placementRepository.get(db, learner.userId, attemptId);
  if (!attempt) throw new PracticeError("not_found", "no placement attempt");
  const { responses } = await stateOf(learner, attempt, { ...options, db });
  return placementResult(placementBank(await loadCurriculum({ ...options, db })), responses, {
    memory: memoryOf(attempt),
  });
}

/** B4: the last finished test, as the result page shows it: always an estimate. */
export type PlacementOutcome = {
  readonly attemptId: string;
  readonly overall: { readonly score: number; readonly band: Band };
  readonly skills: Readonly<Record<Skill, { readonly score: number; readonly band: Band; readonly answered: number }>>;
  readonly weakest: Skill | null;
  /**
   * The path the test points to (the one that starts at the estimated band; P5 gets the last one, P5_TOP), never
   * below the band earned by exam, and whether its lessons exist yet.
   */
  readonly path: LearningPath;
  readonly pathReady: boolean;
  /** The path "Start" gives: `path`, or the nearest earlier one with lessons while `path` has none. */
  readonly startPath: LearningPath;
  /** The path the learner is on now, if any. */
  readonly currentPath: LearningPath | null;
  /** The band earned by exam, if any: the path never points below it, whatever the estimate (US-6). */
  readonly earnedBand: Band | null;
  /** A newer test is under way (a retake): Today offers to resume it rather than this result. */
  readonly retakeOpen: boolean;
};

/** The result of the learner's last finished test, or null when none is finished (B1 again). */
export async function getPlacementOutcome(
  learner: Learner,
  options: PlacementOptions = {},
): Promise<PlacementOutcome | null> {
  const db = options.db ?? getDb();
  // A test whose finish was lost is finished first.
  const open = await openAttempt(learner, { ...options, db });
  const latest = await placementRepository.lastFinished(db, learner.userId);
  if (!latest) return null;
  const [result, profile] = await Promise.all([
    placementEstimate(learner, latest.id, { ...options, db }),
    profileRepository.get(db, learner.userId),
  ]);
  const skills = Object.fromEntries(
    Object.entries(result.skills).map(([skill, estimate]) => [
      skill,
      { score: estimate.score, band: bandOf(estimate.score), answered: estimate.answered },
    ]),
  ) as PlacementOutcome["skills"];
  // The band write was lost after the finish (a failure between the two): written now.
  if (profile?.overallBand == null) {
    await profileRepository.upsert(db, learner.userId, {
      overallBand: placementBand(result.overall.band, profile?.earnedBand),
    });
  }
  const curriculum = await loadCurriculum({ ...options, db });
  const path = pathForBand(placementBand(result.overall.band, profile?.earnedBand));
  const ready = pathHasContent(curriculum, path);
  return {
    attemptId: latest.id,
    overall: result.overall,
    skills,
    weakest: result.weakest,
    path,
    pathReady: ready,
    startPath: ready ? path : nearestPathWithContent(curriculum, path),
    currentPath: profile?.currentPath ?? null,
    earnedBand: profile?.earnedBand ?? null,
    retakeOpen: Boolean(open && !open.finished),
  };
}

/**
 * "Start the path" on B4: the path the last test points to becomes the learner's, by their choice. While its lessons
 * are not written yet, the nearest earlier path with lessons instead (the page says so), so Today always has a lesson
 * to offer.
 */
export async function startPlacementPath(
  learner: Learner,
  attemptId: string,
  options: PlacementOptions = {},
): Promise<LearningPath> {
  const db = options.db ?? getDb();
  const outcome = await getPlacementOutcome(learner, { ...options, db });
  if (!outcome) throw new PracticeError("not_found", "no finished placement test");
  // The page showed another result than the last one (a retake finished in another tab): it reloads first.
  if (outcome.attemptId !== attemptId) throw new PracticeError("conflict", "not the last result");
  const path = outcome.startPath;
  return (await profileRepository.upsert(db, learner.userId, { currentPath: path })).currentPath ?? path;
}
