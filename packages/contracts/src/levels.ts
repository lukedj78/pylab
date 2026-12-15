import { z } from "zod";

/**
 * The PyLab competence scale (PRD §Solution overview): five bands on the internal 10–90 scale. Order matters: it is
 * the ladder. The numeric bounds are a proposal to be tuned with the first learners' data (PRD Decisions, 4).
 */
export const bandSchema = z.enum(["P1", "P2", "P3", "P4", "P5"]);
export type Band = z.infer<typeof bandSchema>;

export type BandRange = { min: number; max: number };

/** Inclusive bounds of each band on the 10–90 scale. Contiguous, no gaps: every whole score belongs to one band. */
export const bandRanges = {
  P1: { min: 10, max: 25 },
  P2: { min: 26, max: 42 },
  P3: { min: 43, max: 58 },
  P4: { min: 59, max: 75 },
  P5: { min: 76, max: 90 },
} as const satisfies Record<Band, BandRange>;

export const SCALE_MIN = 10;
export const SCALE_MAX = 90;

/** The band a score falls in. Scores outside the scale are clamped to it; fractions round to the nearest whole. */
export function bandOf(score: number): Band {
  if (Number.isNaN(score)) throw new Error("bandOf: score is NaN");
  const whole = Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(score)));
  for (const band of bandSchema.options) if (whole <= bandRanges[band].max) return band;
  return "P5";
}

/**
 * The four skills measured and practised separately (PRD §Solution overview, 2): reading code (predict the output),
 * writing code (exercises checked by tests), debugging (find and fix a bug) and concepts (quizzes).
 */
export const skillSchema = z.enum(["read_code", "write_code", "debug", "concepts"]);
export type Skill = z.infer<typeof skillSchema>;

/**
 * The learning paths, one band step each, then the last one: `P5_TOP`, the modules of the top band, closed by the P5
 * exam, which completes the scale instead of promoting (there is no band above P5). Order matters: it is the ladder.
 */
export const learningPathSchema = z.enum(["P1_P2", "P2_P3", "P3_P4", "P4_P5", "P5_TOP"]);
export type LearningPath = z.infer<typeof learningPathSchema>;

/** The band a path starts from and the one it leads to; the top path leads to the band it starts from. */
export function pathBands(path: LearningPath): { from: Band; to: Band } {
  const [from, to] = path.split("_") as [Band, Band | "TOP"];
  return { from, to: to === "TOP" ? from : to };
}

/**
 * The kinds of item (PRD §Tipi di item), with the skill each one measures and how it is marked: "closed" compares the
 * answer with the key, "tests" runs the learner's code against the item's tests in the sandbox. Never a model.
 */
export const itemKindSchema = z.enum([
  "multiple_choice",
  "predict_output",
  "complete_line",
  "code_exercise",
  "fix_bug",
]);
export type ItemKind = z.infer<typeof itemKindSchema>;

export const itemKinds = {
  multiple_choice: { skill: "concepts", marking: "closed" },
  predict_output: { skill: "read_code", marking: "closed" },
  complete_line: { skill: "write_code", marking: "tests" },
  code_exercise: { skill: "write_code", marking: "tests" },
  fix_bug: { skill: "debug", marking: "tests" },
} as const satisfies Record<ItemKind, { skill: Skill; marking: "closed" | "tests" }>;
