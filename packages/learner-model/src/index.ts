import { type Curriculum, type EvidenceCheck, ITEM_KIND_SKILL, type Item, type Objective } from "@pylab/curriculum";

/**
 * @pylab/learner-model — what a learner can do, read from their graded attempts (PRD §Learning model): each "so fare"
 * objective of the curriculum moves `not_started → practising → evidenced` when its evidence checks are met by the
 * items. Pure logic: no database, no model calls. Correctness always comes from the tests or the answer key, never
 * from a model's opinion. `secured` (evidence that lasts over time) arrives with spaced review.
 */

/** One graded attempt on an item: a code run against its tests, or an answer to a closed item. */
export interface Attempt {
  readonly itemId: string;
  readonly passed: boolean;
  readonly at: Date;
  /**
   * Whether the server graded it: a closed answer, or code run in the server sandbox. A code check graded in the
   * learner's browser is `false` — it can be falsified, so it counts for practice but never towards the exam (PRD
   * Decisions 6). Required, so that no caller can forget to say where a result came from.
   */
  readonly verified: boolean;
}

/** The attempts that may count towards the exam: only those the server graded (PRD Decisions 6, revised in #205). */
export function examAttempts<T extends Attempt>(attempts: readonly T[]): T[] {
  return attempts.filter((attempt) => attempt.verified);
}

export type ObjectiveState = "not_started" | "practising" | "evidenced";

/** Closed-item accuracy is read over this many most recent attempts per objective. */
export const RECENT_CLOSED_ATTEMPTS = 10;

export interface ObjectiveRecord {
  readonly objective: Objective;
  readonly state: ObjectiveState;
  readonly attempts: number;
  /** Code items solved with every test green, without having seen the solution. */
  readonly solved: number;
  /** Share of right answers on the recent closed attempts, null when there were none. */
  readonly closedAccuracy: number | null;
}

const CLOSED_SKILLS = new Set(["concepts", "read_code"]);

function isClosed(item: Item): boolean {
  return item.kind === "multiple_choice" || item.kind === "predict_output";
}

function checkMet(
  check: EvidenceCheck,
  attempts: readonly { item: Item; attempt: Attempt }[],
  solutionShown: ReadonlySet<string>,
): boolean {
  if (check.kind === "closed_accuracy") {
    const skills = new Set<string>(check.skills);
    const closed = attempts.filter(({ item }) => isClosed(item) && skills.has(ITEM_KIND_SKILL[item.kind]));
    const recent = closed.slice(-RECENT_CLOSED_ATTEMPTS);
    if (new Set(recent.map(({ item }) => item.id)).size < check.minItems) return false;
    const right = recent.filter(({ attempt }) => attempt.passed).length;
    return right / recent.length >= check.minAccuracy;
  }
  const solved = new Set(
    attempts
      .filter(({ item, attempt }) => !isClosed(item) && ITEM_KIND_SKILL[item.kind] === check.skill && attempt.passed)
      .filter(({ item }) => !solutionShown.has(item.id))
      .map(({ item }) => item.id),
  );
  return solved.size >= check.minSolved;
}

/**
 * Every objective's state from the learner's attempts (oldest first) and the items whose solution they asked to see.
 * Attempts on unknown items are ignored (an item rewritten takes a new id; the old one is gone).
 * This counts browser-graded attempts too: anything about the exam reads `examAttempts(...)` first (services
 * `getExamEvidence`).
 */
export function objectiveRecords(
  curriculum: Pick<Curriculum, "getItem" | "objectives">,
  attempts: readonly Attempt[],
  solutionShown: ReadonlySet<string> = new Set(),
  objectives: readonly Objective[] = curriculum.objectives,
): ObjectiveRecord[] {
  const byObjective = new Map<string, { item: Item; attempt: Attempt }[]>();
  for (const attempt of [...attempts].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const item = curriculum.getItem(attempt.itemId);
    if (!item) continue;
    const list = byObjective.get(item.objective) ?? [];
    list.push({ item, attempt });
    byObjective.set(item.objective, list);
  }
  return objectives.map((objective) => {
    const list = byObjective.get(objective.id) ?? [];
    const closed = list.filter(({ item }) => isClosed(item) && CLOSED_SKILLS.has(ITEM_KIND_SKILL[item.kind]));
    const recent = closed.slice(-RECENT_CLOSED_ATTEMPTS);
    const solved = new Set(
      list
        .filter(({ item, attempt }) => !isClosed(item) && attempt.passed && !solutionShown.has(item.id))
        .map(({ item }) => item.id),
    ).size;
    const evidenced =
      list.length > 0 && objective.evidence.checks.every((check) => checkMet(check, list, solutionShown));
    return {
      objective,
      state: evidenced ? "evidenced" : list.length > 0 ? "practising" : "not_started",
      attempts: list.length,
      solved,
      closedAccuracy: recent.length > 0 ? recent.filter(({ attempt }) => attempt.passed).length / recent.length : null,
    };
  });
}

/** The state of one objective. */
export function objectiveState(
  curriculum: Pick<Curriculum, "getItem" | "getObjective" | "objectives">,
  objectiveId: string,
  attempts: readonly Attempt[],
  solutionShown: ReadonlySet<string> = new Set(),
): ObjectiveState {
  const objective = curriculum.getObjective(objectiveId);
  if (!objective) return "not_started";
  return objectiveRecords(curriculum, attempts, solutionShown, [objective])[0]?.state ?? "not_started";
}

export interface ItemsSummary {
  /** Items with at least one attempt. */
  readonly attempted: number;
  /** Items right on the first attempt. */
  readonly firstTry: number;
  /** Items right at some point, without the solution shown. */
  readonly solved: number;
  readonly total: number;
}

/** How a set of items went (the last-result card of Today: "3 exercises out of 3 on the first try"). */
export function itemsSummary(
  itemIds: readonly string[],
  attempts: readonly Attempt[],
  solutionShown: ReadonlySet<string> = new Set(),
): ItemsSummary {
  const sorted = [...attempts].sort((a, b) => a.at.getTime() - b.at.getTime());
  let attempted = 0;
  let firstTry = 0;
  let solved = 0;
  for (const itemId of itemIds) {
    const mine = sorted.filter((attempt) => attempt.itemId === itemId);
    if (mine.length === 0) continue;
    attempted += 1;
    if (mine[0]?.passed && !solutionShown.has(itemId)) firstTry += 1;
    if (mine.some((attempt) => attempt.passed) && !solutionShown.has(itemId)) solved += 1;
  }
  return { attempted, firstTry, solved, total: itemIds.length };
}
