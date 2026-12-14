import type { Band, Skill } from "@pylab/contracts";
import type { Rng } from "./rng.ts";
import { bandIndex, HIGHEST_BAND_INDEX, LOWEST_BAND_INDEX, thetaToBand, thetaToScore } from "./scale.ts";

/**
 * The adaptive engine for one skill, ported from Fluently's placement engine to the P scale.
 *
 * Ability: theta in band steps, 0 = P1 … 4 = P5 (scale.ts).
 *
 * Estimate: a simple IRT model (3PL with a fixed slope). An item of band Pk has difficulty k - 1 and a guessing floor:
 * 1 / options for a closed item, `CODE_GUESS` for a code item (tests are hardly passed by luck), so
 * P(correct | theta) = c + (1 - c) / (1 + e^(-slope * (theta - b))). The ability is the posterior mean (EAP) over a
 * grid with a normal prior; its posterior standard deviation says how precise it is.
 *
 * Selection (a staircase on top of the estimate): the next item targets the band of the current estimate, but is at
 * least one band harder than the last item after a right answer and one band easier after a wrong one (within
 * P1..P5). One item of that band is drawn with the injected RNG, never one already answered. When the band has no
 * unused item, the nearest band is used, preferring the direction of the last answer.
 *
 * Stop rule: after `maxItems` answers, or when the skill's items run out, or (from `minItems` answers on) when the
 * band has not changed over the last `stableWindow` answers and the posterior sd is at most `targetSd`. A skill whose
 * bank holds fewer servable items than `minItems` stops when they run out: the bank must hold enough (the placement
 * bank's own tests check it).
 *
 * Item memory (optional, across attempts): suspended items are never served; within a band an item not seen recently
 * is preferred, else the one seen longest ago, so the measurement stays on target. The engine scores every answer it
 * is given: leaving out the answers to items suspended later is the run's job (run.ts).
 */

/** What the engine needs to know about an item: no prompt, no key, no tests. */
export interface AssessmentItem {
  readonly id: string;
  readonly skill: Skill;
  readonly band: Band;
  /** Number of options of a closed item; absent for a code item, checked by tests. */
  readonly options?: number;
}

export interface AdaptiveConfig {
  /** Never stop on stability before this many answers. */
  minItems: number;
  /** Hard cap on answers for the skill. */
  maxItems: number;
  /** Maximum posterior standard deviation (in band steps) for a stable band. */
  targetSd: number;
  /** Number of last answers over which the estimated band must not change. */
  stableWindow: number;
  /** IRT slope: how sharply the chance of success changes around an item's band. */
  slope: number;
  /** Prior mean of theta (1 = P2) and its standard deviation. */
  priorMean: number;
  priorSd: number;
}

/** 6–10 items per skill (PRD §Solution overview, 3). The prior sits on P2: most testers are beginners or near it. */
export const DEFAULT_ADAPTIVE_CONFIG: AdaptiveConfig = {
  minItems: 6,
  maxItems: 10,
  targetSd: 0.6,
  stableWindow: 3,
  slope: 1.7,
  priorMean: 1,
  priorSd: 1.5,
};

/** The chance of passing every test of a code item by luck. */
export const CODE_GUESS = 0.02;

/** One answered item. */
export interface AdaptiveResponse {
  itemId: string;
  correct: boolean;
}

export interface AbilityEstimate {
  /** Posterior mean on the 0 (P1) to 4 (P5) scale. */
  theta: number;
  /** Posterior standard deviation, in band steps. */
  sd: number;
  /** The same ability on the 10–90 scale. */
  score: number;
  band: Band;
}

export type StopReason = "stable" | "max-items" | "bank-exhausted";

/** What the learner met in earlier attempts. Built by the caller from stored answers; the engine stays pure. */
export interface ItemMemory {
  /** When each item was last served to this learner in an earlier attempt, in milliseconds since the epoch. */
  lastSeen: ReadonlyMap<string, number>;
  /** Items taken out of this learner's tests: never served, never scored. */
  suspended: ReadonlySet<string>;
  /** Items last seen at or after this time count as seen recently. */
  recentSince: number;
}

export type AdaptiveStep<I extends AssessmentItem = AssessmentItem> =
  | { done: false; item: I; estimate: AbilityEstimate }
  | { done: true; reason: StopReason; estimate: AbilityEstimate };

const GRID_MIN = -1.5;
const GRID_MAX = 5.5;
const GRID_STEP = 0.05;
const GRID: readonly number[] = Array.from(
  { length: Math.round((GRID_MAX - GRID_MIN) / GRID_STEP) + 1 },
  (_, index) => GRID_MIN + index * GRID_STEP,
);

/** The guessing floor of an item. */
export function guessOf(item: AssessmentItem): number {
  if (item.options === undefined) return CODE_GUESS;
  if (!Number.isInteger(item.options) || item.options < 2)
    throw new Error(`item ${item.id}: options must be 2 or more`);
  return 1 / item.options;
}

/** The chance that a learner of ability theta gets the item right. */
export function probabilityCorrect(
  theta: number,
  item: AssessmentItem,
  slope: number = DEFAULT_ADAPTIVE_CONFIG.slope,
): number {
  const guess = guessOf(item);
  return guess + (1 - guess) / (1 + Math.exp(-slope * (theta - bandIndex(item.band))));
}

const servableBy = (memory: ItemMemory | undefined) => (item: AssessmentItem) =>
  memory === undefined || !memory.suspended.has(item.id);

/** Within one band: an item not seen recently, at random; else the one seen longest ago. */
function pick<I extends AssessmentItem>(candidates: readonly I[], rng: Rng, memory: ItemMemory | undefined): I {
  const draw = (pool: readonly I[]) => pool[Math.min(Math.floor(rng() * pool.length), pool.length - 1)] as I;
  if (memory === undefined) return draw(candidates);
  const fresh = candidates.filter((item) => {
    const seen = memory.lastSeen.get(item.id);
    return seen === undefined || seen < memory.recentSince;
  });
  if (fresh.length > 0) return draw(fresh);
  const oldest = Math.min(...candidates.map((item) => memory.lastSeen.get(item.id) ?? 0));
  return draw(candidates.filter((item) => (memory.lastSeen.get(item.id) ?? 0) === oldest));
}

type Scored<I> = { item: I; correct: boolean };

/** The responses of one skill with their items, in answer order. Throws on an unknown or repeated item. */
function scoredItems<I extends AssessmentItem>(
  bank: readonly I[],
  skill: Skill,
  responses: readonly AdaptiveResponse[],
): Scored<I>[] {
  const byId = new Map(bank.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const scored: Scored<I>[] = [];
  for (const response of responses) {
    const item = byId.get(response.itemId);
    if (item === undefined) throw new Error(`unknown item ${response.itemId}`);
    if (item.skill !== skill) continue;
    if (seen.has(item.id)) throw new Error(`item ${item.id} answered twice`);
    seen.add(item.id);
    scored.push({ item, correct: response.correct });
  }
  return scored;
}

function estimateFromScored(scored: readonly Scored<AssessmentItem>[], config: AdaptiveConfig): AbilityEstimate {
  const logPosterior = GRID.map((theta) => {
    let log = -((theta - config.priorMean) ** 2) / (2 * config.priorSd ** 2);
    for (const { item, correct } of scored) {
      const p = probabilityCorrect(theta, item, config.slope);
      log += Math.log(correct ? p : 1 - p);
    }
    return log;
  });
  const peak = Math.max(...logPosterior);
  const weights = logPosterior.map((log) => Math.exp(log - peak));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let mean = 0;
  for (const [index, theta] of GRID.entries()) mean += (theta * (weights[index] ?? 0)) / total;
  let variance = 0;
  for (const [index, theta] of GRID.entries()) variance += ((theta - mean) ** 2 * (weights[index] ?? 0)) / total;
  return { theta: mean, sd: Math.sqrt(variance), score: thetaToScore(mean), band: thetaToBand(mean) };
}

/** The ability estimate for one skill from the answers so far (answers to other skills are ignored). */
export function estimateAbility(
  bank: readonly AssessmentItem[],
  skill: Skill,
  responses: readonly AdaptiveResponse[],
  config: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): AbilityEstimate {
  return estimateFromScored(scoredItems(bank, skill, responses), config);
}

/** Why the skill should stop now, or null to go on. See the stop rule at the top of this file. */
export function stopReason(
  bank: readonly AssessmentItem[],
  skill: Skill,
  responses: readonly AdaptiveResponse[],
  config: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
  memory?: ItemMemory,
): StopReason | null {
  if (config.minItems > config.maxItems) throw new Error("minItems is above maxItems");
  const scored = scoredItems(bank, skill, responses);
  if (scored.length >= config.maxItems) return "max-items";
  const answered = new Set(scored.map(({ item }) => item.id));
  const servable = servableBy(memory);
  if (!bank.some((item) => item.skill === skill && !answered.has(item.id) && servable(item))) return "bank-exhausted";
  if (scored.length < config.minItems) return null;

  const current = estimateFromScored(scored, config);
  if (current.sd > config.targetSd) return null;
  for (let back = 1; back < config.stableWindow; back += 1) {
    if (estimateFromScored(scored.slice(0, scored.length - back), config).band !== current.band) return null;
  }
  return "stable";
}

/** The next item for the skill, or null when every item of the skill is used. No stop rule: see `nextStep`. */
export function selectNextItem<I extends AssessmentItem>(
  bank: readonly I[],
  skill: Skill,
  responses: readonly AdaptiveResponse[],
  rng: Rng,
  config: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
  memory?: ItemMemory,
): I | null {
  const scored = scoredItems(bank, skill, responses);
  const answered = new Set(scored.map(({ item }) => item.id));
  const servable = servableBy(memory);
  const available = bank.filter((item) => item.skill === skill && !answered.has(item.id) && servable(item));
  if (available.length === 0) return null;

  const last = scored.at(-1);
  let target = bandIndex(estimateFromScored(scored, config).band);
  // Staircase: strictly harder after a right answer, strictly easier after a wrong one.
  if (last !== undefined) {
    const lastIndex = bandIndex(last.item.band);
    target = last.correct
      ? Math.max(target, Math.min(lastIndex + 1, HIGHEST_BAND_INDEX))
      : Math.min(target, Math.max(lastIndex - 1, LOWEST_BAND_INDEX));
  }
  const preferHarder = last?.correct ?? true;
  const bandsByDistance = [...Array(HIGHEST_BAND_INDEX + 1).keys()].sort((a, b) => {
    const byDistance = Math.abs(a - target) - Math.abs(b - target);
    if (byDistance !== 0) return byDistance;
    return preferHarder ? b - a : a - b;
  });
  for (const index of bandsByDistance) {
    const candidates = available.filter((item) => bandIndex(item.band) === index);
    if (candidates.length > 0) return pick(candidates, rng, memory);
  }
  /* v8 ignore next */
  return null;
}

/** One step of an adaptive run: the next item, or why it stops and the final estimate. */
export function nextStep<I extends AssessmentItem>(
  bank: readonly I[],
  skill: Skill,
  responses: readonly AdaptiveResponse[],
  rng: Rng,
  config: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
  memory?: ItemMemory,
): AdaptiveStep<I> {
  const estimate = estimateAbility(bank, skill, responses, config);
  const reason = stopReason(bank, skill, responses, config, memory);
  if (reason !== null) return { done: true, reason, estimate };
  const item = selectNextItem(bank, skill, responses, rng, config, memory);
  /* v8 ignore next */
  if (item === null) return { done: true, reason: "bank-exhausted", estimate };
  return { done: false, item, estimate };
}
