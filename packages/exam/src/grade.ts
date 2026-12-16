import type { Band, Skill, Track } from "@pylab/contracts";
import { type CodeRule, EXAM_SKILLS, type ExamRules, examRules } from "./rules.ts";

/**
 * Grading an exam: each skill by its rule, then the promotion. Correctness is decided by the tests and the answer
 * keys, never by a model; the only model in the exam is the assessor's rubric on the P4–P5 final project, whose runs
 * arrive here as plain verdicts.
 */

/** A closed part (reading code, concepts): how many right out of how many asked. */
export type ClosedPart = { readonly kind: "closed"; readonly correct: number; readonly total: number };

/** A code part (writing code, debugging): for each of the exam's exercises, whether every test passed on the server. */
export type CodePart = { readonly kind: "code"; readonly passed: readonly boolean[] };

/** The final project of P4–P5: its tests, and the rubric runs so far (true = the rubric is met). */
export type ProjectPart = { readonly testsPassed: boolean; readonly rubric: readonly boolean[] };

export type ExamAnswers = {
  readonly read_code: ClosedPart;
  readonly concepts: ClosedPart;
  readonly write_code: CodePart;
  readonly debug: CodePart;
  /** Only for the bands with a final project. */
  readonly project?: ProjectPart;
};

export type RubricVerdict = "met" | "not_met" | "third_run";

/**
 * The rubric's verdict from its runs: two that agree decide; two that disagree need a third, which decides. Fewer
 * than two runs, or more than three, is a caller's mistake.
 */
export function rubricVerdict(runs: readonly boolean[]): RubricVerdict {
  if (runs.length < 2 || runs.length > 3) throw new Error(`rubricVerdict: ${runs.length} runs, expected 2 or 3`);
  const [first, second, third] = runs;
  if (first === second) return first ? "met" : "not_met";
  if (third === undefined) return "third_run";
  return third ? "met" : "not_met";
}

export type SkillVerdict = {
  readonly passed: boolean;
  /** What was reached and what was needed, for the result screen (E3/E4): shares for closed parts, counts for code. */
  readonly score: number;
  readonly needed: number;
  /** Passed in an earlier attempt and still valid (partial promotion): not asked again. */
  readonly carried: boolean;
  /** Writing code in P4–P5: how the final project went, so the result says why when the exercises were enough. */
  readonly project?: { readonly testsPassed: boolean; readonly rubric: "met" | "not_met" };
};

export type ExamVerdict =
  | {
      readonly status: "decided";
      readonly rulesVersion: string;
      readonly band: Band;
      /** Every skill passed (now or carried): the learner moves up a band. */
      readonly promoted: boolean;
      readonly skills: Readonly<Record<Skill, SkillVerdict>>;
      /**
       * The skills passed in this attempt, carried ones left out: what to store for `carriedSkills`, so a skill holds
       * for `partialValidDays` from the attempt that passed it and carrying it never renews it.
       */
      readonly passedNow: readonly Skill[];
    }
  /** The project's tests passed and the rubric has not run yet: run it twice, then grade again. */
  | { readonly status: "needs_rubric"; readonly rulesVersion: string; readonly band: Band }
  /** The rubric's two runs disagree: run it once more, then grade again. */
  | { readonly status: "third_run"; readonly rulesVersion: string; readonly band: Band };

const whole = (value: number) => Number.isInteger(value) && value >= 0;

function closedVerdict(part: ClosedPart, rules: ExamRules): SkillVerdict {
  if (!whole(part.total) || !whole(part.correct) || part.correct > part.total) {
    throw new Error("closed part out of range");
  }
  // In whole numbers, no division: 13 of 20 is exactly 65%, 11 of 17 (64.7%) is not.
  const percent = Math.round(rules.closedThreshold * 100);
  return {
    passed: part.total > 0 && part.correct * 100 >= percent * part.total,
    score: part.total === 0 ? 0 : part.correct / part.total,
    needed: rules.closedThreshold,
    carried: false,
  };
}

function codeVerdict(part: CodePart, rule: CodeRule, skill: Skill): SkillVerdict {
  if (part.passed.length !== rule.of) {
    throw new Error(`${skill} has ${part.passed.length} exercises, the exam has ${rule.of}`);
  }
  const solved = part.passed.filter(Boolean).length;
  return { passed: solved >= rule.required, score: solved, needed: rule.required, carried: false };
}

const CARRIED: SkillVerdict = { passed: true, score: 1, needed: 1, carried: true };

/**
 * Grades an attempt at a band's exam, under the rules of `rulesVersion` (the current ones by default). `carried` are
 * the skills passed in an earlier attempt that still hold (see `carriedSkills`): their parts are not asked again and
 * their answers, if any, are ignored. With a final project, writing code needs its exercises first, then the project's
 * tests, then the rubric: the rubric runs only when it can still change the outcome.
 */
export function gradeExam(
  band: Band,
  answers: Partial<ExamAnswers>,
  options: { carried?: readonly Skill[]; rulesVersion?: string; track?: Track } = {},
): ExamVerdict {
  const rules = examRules(band, options.rulesVersion, options.track);
  const carried = new Set(options.carried ?? []);
  const base = { rulesVersion: rules.version, band };

  const missing = (skill: Skill): never => {
    throw new Error(`gradeExam: no answers for ${skill}, which is not carried`);
  };
  const verdictOf = (skill: Skill): SkillVerdict | "needs_rubric" | "third_run" => {
    if (carried.has(skill)) return CARRIED;
    switch (skill) {
      case "read_code":
      case "concepts":
        return closedVerdict(answers[skill] ?? missing(skill), rules);
      case "debug":
        return codeVerdict(answers.debug ?? missing(skill), rules.debug, skill);
      case "write_code": {
        const exercises = codeVerdict(answers.write_code ?? missing(skill), rules.writeCode, skill);
        if (!rules.finalProject || !exercises.passed) return exercises;
        const project = answers.project;
        if (!project) throw new Error("gradeExam: this band's exam has a final project");
        if (!project.testsPassed) {
          return { ...exercises, passed: false, project: { testsPassed: false, rubric: "not_met" } };
        }
        if (project.rubric.length === 0) return "needs_rubric";
        const rubric = rubricVerdict(project.rubric);
        if (rubric === "third_run") return "third_run";
        return { ...exercises, passed: rubric === "met", project: { testsPassed: true, rubric } };
      }
    }
  };

  const entries: [Skill, SkillVerdict][] = [];
  for (const skill of EXAM_SKILLS) {
    const verdict = verdictOf(skill);
    if (verdict === "needs_rubric" || verdict === "third_run") return { status: verdict, ...base };
    entries.push([skill, verdict]);
  }
  const skills = Object.fromEntries(entries) as Record<Skill, SkillVerdict>;
  return {
    status: "decided",
    ...base,
    promoted: EXAM_SKILLS.every((skill) => skills[skill].passed),
    skills,
    passedNow: EXAM_SKILLS.filter((skill) => skills[skill].passed && !skills[skill].carried),
  };
}
