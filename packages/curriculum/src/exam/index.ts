import type { Item } from "../types.ts";
import type { Band, Skill } from "../vocabulary.ts";
import { EXAM_P1_CONCEPTS, EXAM_P1_READ_CODE } from "./p1-closed.ts";
import { EXAM_P1_DEBUG, EXAM_P1_WRITE_CODE } from "./p1-code.ts";
import { EXAM_P2_CONCEPTS, EXAM_P2_READ_CODE } from "./p2-closed.ts";
import { EXAM_P2_DEBUG, EXAM_P2_WRITE_CODE } from "./p2-code.ts";
import { EXAM_P3_CONCEPTS, EXAM_P3_READ_CODE } from "./p3-closed.ts";
import { EXAM_P3_DEBUG, EXAM_P3_WRITE_CODE } from "./p3-code.ts";

/**
 * The level-up exams' item bank (PRD §Regole dell'esame): items written for the exam alone, never in a lesson or in
 * the placement test (numbers from 201). Each band's exam has three versions (`EXAM_RULES.versions`, @pylab/exam); a
 * version is a fixed form, the same items in the same order for everyone who takes it. Code items keep hidden tests,
 * graded on the server.
 */
export const EXAM_ITEMS: readonly Item[] = [
  ...EXAM_P1_READ_CODE,
  ...EXAM_P1_CONCEPTS,
  ...EXAM_P1_WRITE_CODE,
  ...EXAM_P1_DEBUG,
  ...EXAM_P2_READ_CODE,
  ...EXAM_P2_CONCEPTS,
  ...EXAM_P2_WRITE_CODE,
  ...EXAM_P2_DEBUG,
  ...EXAM_P3_READ_CODE,
  ...EXAM_P3_CONCEPTS,
  ...EXAM_P3_WRITE_CODE,
  ...EXAM_P3_DEBUG,
];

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
}

/** The version-th block of a list, `size` items each (the bank lists version 1, then 2, then 3). */
const block = <T extends { id: string }>(items: readonly T[], version: number, size: number) =>
  items.slice((version - 1) * size, version * size).map((item) => item.id);

const p1Form = (version: number): ExamForm => ({
  band: "P1",
  version,
  items: {
    read_code: block(EXAM_P1_READ_CODE, version, 6),
    concepts: block(EXAM_P1_CONCEPTS, version, 6),
    write_code: block(EXAM_P1_WRITE_CODE, version, 4),
    debug: block(EXAM_P1_DEBUG, version, 2),
  },
});

const p2Form = (version: number): ExamForm => ({
  band: "P2",
  version,
  items: {
    read_code: block(EXAM_P2_READ_CODE, version, 6),
    concepts: block(EXAM_P2_CONCEPTS, version, 6),
    write_code: block(EXAM_P2_WRITE_CODE, version, 4),
    debug: block(EXAM_P2_DEBUG, version, 2),
  },
});

const p3Form = (version: number): ExamForm => ({
  band: "P3",
  version,
  items: {
    read_code: block(EXAM_P3_READ_CODE, version, 6),
    concepts: block(EXAM_P3_CONCEPTS, version, 6),
    write_code: block(EXAM_P3_WRITE_CODE, version, 4),
    debug: block(EXAM_P3_DEBUG, version, 2),
  },
});

/** Every exam written so far, by band: a band with no forms has no exam yet (its path ends without one). */
export const EXAM_FORMS: Readonly<Partial<Record<Band, readonly ExamForm[]>>> = {
  P1: [p1Form(1), p1Form(2), p1Form(3)],
  P2: [p2Form(1), p2Form(2), p2Form(3)],
  P3: [p3Form(1), p3Form(2), p3Form(3)],
};

const examById = new Map(EXAM_ITEMS.map((item) => [item.id, item]));

export function getExamItem(id: string): Item | undefined {
  return examById.get(id);
}

/** A version of a band's exam, or undefined when that band's exam is not written yet. */
export function examForm(band: Band, version: number): ExamForm | undefined {
  return EXAM_FORMS[band]?.find((form) => form.version === version);
}

/** Whether a band's exam exists (all its versions written). */
export function hasExam(band: Band): boolean {
  return (EXAM_FORMS[band]?.length ?? 0) > 0;
}
