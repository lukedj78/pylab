import type { Band, Skill } from "../vocabulary.ts";

/**
 * The parts of an exam, in order (board E1): reading code and concepts, writing code, debugging, and in P4–P5 the
 * final project (#166), which is part of writing code: asked after the debugging, only when the form has one.
 */
export const EXAM_PARTS = [
  { part: 1, skills: ["read_code", "concepts"], minutes: 15, project: false },
  { part: 2, skills: ["write_code"], minutes: 30, project: false },
  { part: 3, skills: ["debug"], minutes: 10, project: false },
  { part: 4, skills: ["write_code"], minutes: 40, project: true },
] as const satisfies readonly { part: number; skills: readonly Skill[]; minutes: number; project: boolean }[];

export type ExamPartNumber = (typeof EXAM_PARTS)[number]["part"];

/** One version of a band's exam: its item ids per skill, in the order they are asked. */
export interface ExamForm {
  readonly band: Band;
  readonly version: number;
  readonly items: Readonly<Record<Skill, readonly string[]>>;
  /**
   * P4–P5: the final project, a longer `code_exercise` item graded by its tests and then by the assessor's rubric
   * (#164). Part of writing code, asked as the exam's fourth part (#166). Its brief is a few paragraphs separated by a
   * blank line; a paragraph whose first line starts with `## ` is headed by the rest of that line (board E2).
   */
  readonly project?: string;
  /**
   * `"ai"`: the exam of the "Python for AI" track (#20), whose `band` is the one the track leaves from (P3), like its
   * modules. Absent: a band's exam on the Python ladder.
   */
  readonly track?: "ai";
}
