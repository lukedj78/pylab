import type { ReviewGrade } from "./scheduler.ts";

/**
 * Automatic grading (as in Fluently: the learner never rates themselves). A review card is a closed item (predict the
 * output, multiple choice), so it is right or wrong, and the time to answer tells how sure the recall was:
 *
 * - wrong → again;
 * - right but slow → hard;
 * - right in the expected time → good;
 * - right and fast → easy.
 *
 * The times grow with the code to read. They are assumed values, to tune with the first learners' review logs.
 */
export const TIME = {
  /** Under this, plus `fastPerLineMs` per line of code, a right answer is easy. */
  fastMs: 4000,
  fastPerLineMs: 1000,
  /** Over this, plus `slowPerLineMs` per line of code, a right answer is hard. */
  slowMs: 20_000,
  slowPerLineMs: 3000,
} as const;

export function timeThresholds(codeLines: number): { fastMs: number; slowMs: number } {
  const lines = Math.max(0, Math.floor(codeLines));
  return { fastMs: TIME.fastMs + TIME.fastPerLineMs * lines, slowMs: TIME.slowMs + TIME.slowPerLineMs * lines };
}

export function gradeAnswer(input: { correct: boolean; responseMs: number; codeLines: number }): ReviewGrade {
  if (!input.correct) return "again";
  const { fastMs, slowMs } = timeThresholds(input.codeLines);
  const ms = Math.max(0, input.responseMs);
  if (ms <= fastMs) return "easy";
  if (ms > slowMs) return "hard";
  return "good";
}
