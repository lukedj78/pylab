import {
  type AssessmentItem,
  type ItemMemory,
  type PlacementResponse,
  type PlacementResult,
  placementProgress,
  placementResult,
} from "@pylab/assessment";
import type { Skill } from "@pylab/contracts";
import { getPlacementItem, ITEM_KIND_SKILL, type Item, PLACEMENT_ITEMS } from "@pylab/curriculum";
import {
  codeSubmissionRepository,
  getDb,
  type PlacementAttemptRow,
  PlacementConflictError,
  placementRepository,
} from "@pylab/db";
import type { RunResult } from "@pylab/sandbox";
import { trackProductEvent } from "./analytics.ts";
import type { Learner } from "./learner.ts";
import {
  type CheckOptions,
  type ClientItem,
  clientItem,
  PracticeError,
  type PracticeOptions,
  statusError,
} from "./practice.ts";
import { serverRunner } from "./sandbox.ts";
import { consumeDailyQuota, DailyLimitError } from "./usage-limits.ts";

/**
 * The placement test (US-4, boards B1–B3): an adaptive run over the placement bank, one section per skill, scored on
 * the server. The run is a pure function of the stored answers (@pylab/assessment), so pausing is just leaving: the
 * next visit asks the same item. Closed answers are checked against the key here; code is run in the server sandbox
 * against every test, hidden ones included, which never reach the browser. No tutor, no hints.
 */

/** The bank as the engine sees it: id, skill, band, and the options of a closed item. */
const BANK: readonly AssessmentItem[] = PLACEMENT_ITEMS.map((item) => ({
  id: item.id,
  skill: ITEM_KIND_SKILL[item.kind],
  band: item.band,
  ...(item.kind === "multiple_choice" || item.kind === "predict_output" ? { options: item.options.length } : {}),
}));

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
  const progress = placementProgress(BANK, attempt.id, responses, { memory: memoryOf(attempt) });
  return { rows, responses, progress };
}

function itemOrThrow(id: string): Item {
  const item = getPlacementItem(id);
  if (!item) throw new Error(`placement item ${id} is missing`);
  return item;
}

/**
 * The learner's open attempt and its state. One whose last answer was stored but whose finish was not (a timeout, a
 * failure between the two writes) is finished here, so it can never hold the learner in a test that asks nothing.
 */
async function openAttempt(learner: Learner, options: PracticeOptions) {
  const db = options.db ?? getDb();
  const open = await placementRepository.open(db, learner.userId);
  if (!open) return null;
  const state = await stateOf(learner, open, { ...options, db });
  if (state.progress.stage.kind === "done") {
    await placementRepository.finish(db, learner.userId, open.id);
    return { attempt: open, state, finished: true as const };
  }
  return { attempt: open, state, finished: false as const };
}

/** B1: whether the learner has a test under way (to resume) or none. */
export async function getPlacementStatus(learner: Learner, options: PracticeOptions = {}) {
  const open = await openAttempt(learner, options);
  if (!open || open.finished) return { open: false as const };
  const { progress } = open.state;
  return { open: true as const, attemptId: open.attempt.id, answered: progress.answered, total: progress.total };
}

/** "Start the test": a new attempt, or the open one (a second tab, a double click). */
export async function startPlacement(learner: Learner, options: PracticeOptions = {}) {
  const db = options.db ?? getDb();
  await openAttempt(learner, { ...options, db });
  // Items suspended for being faulty arrive with the item review (admin); none yet. Fixed for the whole attempt.
  const attempt = await placementRepository.start(db, learner.userId, []);
  return { attemptId: attempt.id };
}

/** B2/B3: the item the open test asks now. */
export async function getPlacementView(learner: Learner, options: PracticeOptions = {}): Promise<PlacementView> {
  const open = await openAttempt(learner, options);
  if (!open) return { kind: "none" };
  const stage = open.state.progress.stage;
  if (stage.kind === "done") return { kind: "done", attemptId: open.attempt.id };
  const { progress } = open.state;
  return {
    kind: "item",
    attemptId: open.attempt.id,
    item: clientItem(itemOrThrow(stage.item.id)),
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
  options: CheckOptions = {},
): Promise<{ done: boolean }> {
  const db = options.db ?? getDb();
  const attempt = await placementRepository.get(db, learner.userId, answer.attemptId);
  if (!attempt || attempt.finishedAt) throw new PracticeError("not_found", "no open placement attempt");
  const { rows, responses, progress } = await stateOf(learner, attempt, { ...options, db });
  const stage = progress.stage;
  if (stage.kind === "done" || stage.item.id !== answer.itemId) throw new PracticeError("conflict", "stale answer");
  const item = itemOrThrow(stage.item.id);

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
    const result: RunResult = await runner.run({
      code: answer.code,
      cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
    });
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
  const after = placementProgress(BANK, attempt.id, [...responses, { skill: stage.skill, itemId: item.id, correct }], {
    memory: memoryOf(attempt),
  });
  const done = after.stage.kind === "done";
  // The result is scored, shown and announced (placement_completed) by the result page (#17).
  if (done) await placementRepository.finish(db, learner.userId, attempt.id);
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
  return placementResult(BANK, responses, { memory: memoryOf(attempt) });
}

/** For tests: the bank the engine runs on. */
export const PLACEMENT_BANK = BANK;
