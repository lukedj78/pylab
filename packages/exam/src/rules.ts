import type { Band, Skill } from "@pylab/contracts";

/**
 * The level-up exam's rules (PRD §Regole dell'esame, Decisions 4), fixed and written down before anyone sits the
 * exam. They are a proposal to be tuned with the first learners' data, so they carry a version: every result records
 * the version that decided it, and a change of rules is a new version, never an edit of an old one.
 *
 * An exam belongs to a band: the band of the path's modules, whose items it asks (the P1→P2 path ends with the P1
 * exam, which promotes to P2). P5 is the top of the scale: its path (P5_TOP) ends with the P5 exam, which completes the
 * scale instead of promoting.
 */
export const EXAM_RULES_VERSION = "2026-12-14.1";

export type CodeRule = {
  /** Exercises whose tests must all pass… */
  readonly required: number;
  /** …out of this many. */
  readonly of: number;
};

export type ExamRules = {
  readonly version: string;
  readonly band: Band;
  /** Reading code and concepts: the share of closed items right, at least. */
  readonly closedThreshold: number;
  readonly writeCode: CodeRule;
  /** Debugging: bugs to fix, each verified by its tests. */
  readonly debug: CodeRule;
  /** P4 and P5: a small final project, its tests plus the assessor's rubric (readability, structure). */
  readonly finalProject: boolean;
  /** A skill passed counts for this many days towards a later attempt (partial promotion). */
  readonly partialValidDays: number;
  /** A new attempt opens after this many days and this many practice sessions since the last one. */
  readonly retakeAfterDays: number;
  readonly retakeAfterSessions: number;
  /** Versions of each exam: a new attempt takes one not seen yet. */
  readonly versions: number;
};

const COMMON = {
  version: EXAM_RULES_VERSION,
  closedThreshold: 0.65,
  debug: { required: 2, of: 2 },
  partialValidDays: 30,
  retakeAfterDays: 7,
  retakeAfterSessions: 5,
  versions: 3,
} as const;

/** The rules of each band's exam, as they are now (version `EXAM_RULES_VERSION`). */
export const EXAM_RULES: Readonly<Record<Band, ExamRules>> = {
  P1: { ...COMMON, band: "P1", writeCode: { required: 3, of: 4 }, finalProject: false },
  P2: { ...COMMON, band: "P2", writeCode: { required: 3, of: 4 }, finalProject: false },
  P3: { ...COMMON, band: "P3", writeCode: { required: 3, of: 4 }, finalProject: false },
  P4: { ...COMMON, band: "P4", writeCode: { required: 2, of: 3 }, finalProject: true },
  P5: { ...COMMON, band: "P5", writeCode: { required: 2, of: 3 }, finalProject: true },
};

/**
 * Every version of the rules ever used, kept as it was: an attempt is regraded and explained (E3, E4) under the
 * version that decided it. A change of rules adds a version here and moves `EXAM_RULES_VERSION`; it never edits one.
 */
export const EXAM_RULES_BY_VERSION: Readonly<Record<string, Readonly<Record<Band, ExamRules>>>> = {
  [EXAM_RULES_VERSION]: EXAM_RULES,
};

/** A band's rules, the current ones unless a version is named; an unknown version is an error. */
export function examRules(band: Band, version: string = EXAM_RULES_VERSION): ExamRules {
  const table = EXAM_RULES_BY_VERSION[version];
  if (!table) throw new Error(`examRules: no rules version ${version}`);
  return table[band];
}

/** The four skills, all needed for the promotion. */
export const EXAM_SKILLS: readonly Skill[] = ["read_code", "write_code", "debug", "concepts"];
