import { type Band, bandOf, SCALE_MIN, type Skill } from "@pylab/contracts";
import {
  type AbilityEstimate,
  type AdaptiveConfig,
  type AdaptiveResponse,
  type AssessmentItem,
  DEFAULT_ADAPTIVE_CONFIG,
  estimateAbility,
  type ItemMemory,
  nextStep,
} from "./adaptive.ts";
import { createSeededRng, hashSeed } from "./rng.ts";

/**
 * One placement attempt as a pure function of what has been answered so far.
 *
 * The run keeps no state of its own: the server stores each answer and asks `placementStage` what comes next. The
 * same answers always give the same next item, because each draw is seeded from the attempt id, the skill and the
 * position. So a reload, a second tab or a paused and resumed attempt see the same item, and the server can refuse an
 * answer to any other one.
 *
 * The item memory must stay the same for the whole attempt (the caller keeps the one read when the attempt began):
 * with another one, the same answers could lead to another item.
 *
 * Order: concepts → reading code → debugging → writing code. The closed sections come first (quick, a warm-up), the
 * code sections after. Each section is adaptive on its own (adaptive.ts).
 */

export const PLACEMENT_SECTIONS: readonly Skill[] = ["concepts", "read_code", "debug", "write_code"];

/** One stored answer, in the order it was given. */
export type PlacementResponse = AdaptiveResponse & { skill: Skill };

export type PlacementStage<I extends AssessmentItem = AssessmentItem> =
  | {
      kind: "item";
      skill: Skill;
      item: I;
      /** 1-based position within the section, and the most items the section can take. */
      number: number;
      max: number;
      /** 1-based position of the section, and how many there are. */
      section: number;
      sections: number;
    }
  | { kind: "done" };

export type PlacementProgress<I extends AssessmentItem = AssessmentItem> = {
  stage: PlacementStage<I>;
  /** Answers so far, every section. */
  answered: number;
  /** The most items the attempt can still take in all: shrinks as sections stop early. */
  total: number;
};

export type PlacementOptions = { config?: AdaptiveConfig; memory?: ItemMemory };

/** A section's answers to items still in the bank (an item retired since is left out, never an error). */
function sectionResponses(bank: readonly AssessmentItem[], responses: readonly PlacementResponse[], skill: Skill) {
  const known = new Set(bank.map((item) => item.id));
  return responses
    .filter((response) => response.skill === skill && known.has(response.itemId))
    .map(({ itemId, correct }) => ({ itemId, correct }));
}

/** What the attempt asks next, and how far along it is. */
export function placementProgress<I extends AssessmentItem>(
  bank: readonly I[],
  attemptId: string,
  responses: readonly PlacementResponse[],
  options: PlacementOptions = {},
): PlacementProgress<I> {
  const config = options.config ?? DEFAULT_ADAPTIVE_CONFIG;
  let stage: PlacementStage<I> | null = null;
  let total = 0;
  for (const [index, skill] of PLACEMENT_SECTIONS.entries()) {
    // Every answer counts towards the section's length, even to an item suspended since: a section that stopped never
    // opens again.
    const answers = sectionResponses(bank, responses, skill);
    if (stage !== null) {
      total += config.maxItems;
      continue;
    }
    const rng = createSeededRng(hashSeed(`${attemptId}:${skill}:${answers.length}`));
    const step = nextStep(bank, skill, answers, rng, config, options.memory);
    if (step.done) {
      total += answers.length;
      continue;
    }
    total += config.maxItems;
    stage = {
      kind: "item",
      skill,
      item: step.item,
      number: answers.length + 1,
      max: config.maxItems,
      section: index + 1,
      sections: PLACEMENT_SECTIONS.length,
    };
  }
  const answered = PLACEMENT_SECTIONS.reduce((sum, skill) => sum + sectionResponses(bank, responses, skill).length, 0);
  return { stage: stage ?? { kind: "done" }, answered, total };
}

/** The item the attempt asks next, or done. */
export function placementStage<I extends AssessmentItem>(
  bank: readonly I[],
  attemptId: string,
  responses: readonly PlacementResponse[],
  options: PlacementOptions = {},
): PlacementStage<I> {
  return placementProgress(bank, attemptId, responses, options).stage;
}

export type SkillResult = AbilityEstimate & { answered: number };

export type PlacementResult = {
  /** One estimate per skill; a skill with no answer keeps the prior (`answered: 0`). */
  skills: Record<Skill, SkillResult>;
  /**
   * The skills that were measured together: the mean of their scores, and its band. Always shown as an estimate.
   * With no skill measured, the lowest band: nothing says more.
   */
  overall: { score: number; band: Band };
  /** The weakest and the strongest measured skill, for the tutor's note (ties go to the earlier section); null if none. */
  weakest: Skill | null;
  strongest: Skill | null;
  /** Every skill has at least one answer. */
  complete: boolean;
};

/** The estimates of a finished (or abandoned) attempt. */
export function placementResult(
  bank: readonly AssessmentItem[],
  responses: readonly PlacementResponse[],
  options: PlacementOptions = {},
): PlacementResult {
  const config = options.config ?? DEFAULT_ADAPTIVE_CONFIG;
  const entries = PLACEMENT_SECTIONS.map((skill) => {
    // Answers to items suspended since the attempt (found faulty) are not scored.
    const answers = sectionResponses(bank, responses, skill).filter(
      (answer) => !options.memory?.suspended.has(answer.itemId),
    );
    return [skill, { ...estimateAbility(bank, skill, answers, config), answered: answers.length }] as const;
  });
  const skills = Object.fromEntries(entries) as Record<Skill, SkillResult>;
  const measured = entries.filter(([, result]) => result.answered > 0);
  const score =
    measured.length > 0
      ? Math.round(measured.reduce((sum, [, result]) => sum + result.score, 0) / measured.length)
      : SCALE_MIN;
  const byScore = (pickLower: boolean) =>
    measured.length === 0
      ? null
      : measured.reduce((best, entry) =>
          pickLower ? (entry[1].score < best[1].score ? entry : best) : entry[1].score > best[1].score ? entry : best,
        )[0];
  return {
    skills,
    overall: { score, band: bandOf(score) },
    weakest: byScore(true),
    strongest: byScore(false),
    complete: measured.length === entries.length,
  };
}
