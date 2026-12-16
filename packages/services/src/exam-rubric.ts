import type { Curriculum, ExamForm } from "@pylab/curriculum";
import {
  codeSubmissionRepository,
  type Db,
  type ExamAttemptRow,
  type ExamRubricRunRow,
  examRepository,
} from "@pylab/db";
import {
  checkRubricDraft,
  examRules,
  nextRubricRun,
  type RubricDraftCheck,
  type RubricEntry,
  type RubricProblem,
  type RubricRules,
  type RubricRun,
  type rubricDraftSchemaOf,
  rubricMessage,
} from "@pylab/exam";
import { examItemOf } from "./exam-forms.ts";
import type { Learner } from "./learner.ts";

/**
 * The final project's rubric (#164), the part of a P4–P5 exam that a model judges: readability and structure, never
 * correctness, after the project's tests have passed. The assessor (apps/web/agent/subagents/assessor) answers with a
 * draft; the code checks it (@pylab/exam `checkRubricDraft`), stores each try, and decides. Two runs, a third when they
 * disagree; a draft that fails the checks, or a call the assessor did not answer, is asked once more, and a second
 * failure leaves the attempt being assessed, with an error in the logs: never a promotion by mistake. Every try is
 * stored, so a run already stored is never asked again and an attempt never takes more than six calls.
 */

/** One call to the assessor: the message it reads and the schema it answers in. */
export type RubricAssessorCall = {
  readonly attemptId: string;
  /** Whose project it is: the spend ledger records an irreversible reference to them, never the id. */
  readonly userId: string;
  readonly run: number;
  readonly try: number;
  readonly message: string;
  readonly outputSchema: ReturnType<typeof rubricDraftSchemaOf>;
};

/**
 * The assessor, behind a port: in the agent, the workflow tool `review_final_project` asks the declared subagent
 * through `ctx.agent("assessor")`; in tests, a fake. It returns the draft as the model gave it, unchecked, and throws
 * when the assessor did not answer: that try is stored as `no_answer`, and a later grading asks the next one.
 */
export type RubricAssessor = (call: RubricAssessorCall) => Promise<unknown>;

/** Where an attempt's rubric stands. */
export type RubricPlan =
  /** The stored runs decide (two that agree, or three): nothing to ask. */
  | { readonly kind: "decided"; readonly runs: readonly boolean[] }
  /** Ask this run, this try. */
  | { readonly kind: "ask"; readonly run: 1 | 2 | 3; readonly try: number; readonly runs: readonly boolean[] }
  /** Every try of this run was refused: nothing more is asked automatically. */
  | { readonly kind: "stuck"; readonly run: number };

/** The rubric of an attempt's rules; an attempt with a final project and no rubric is a mistake in the rules. */
export function rubricOf(attempt: ExamAttemptRow): RubricRules {
  const rubric = examRules(attempt.band, attempt.rulesVersion, attempt.track).rubric;
  if (!rubric) throw new Error(`exam rules ${attempt.rulesVersion} have no rubric for ${attempt.band}`);
  return rubric;
}

const heldRuns = (rows: readonly ExamRubricRunRow[]) =>
  rows.filter((row) => row.outcome !== "invalid").sort((a, b) => a.run - b.run);

/** The verdicts of the runs that held, in run order. */
export const rubricVerdicts = (rows: readonly ExamRubricRunRow[]) => heldRuns(rows).map((row) => row.outcome === "met");

/** The runs that held, as @pylab/exam reads them (for the feedback on E3 and E4). */
export const rubricRunsOf = (rows: readonly ExamRubricRunRow[]): RubricRun[] =>
  heldRuns(rows).map((row) => ({
    met: row.outcome === "met",
    criteria: (row.criteria ?? []) as RubricEntry[],
  }));

export function rubricPlan(rows: readonly ExamRubricRunRow[], rubric: RubricRules): RubricPlan {
  const runs = rubricVerdicts(rows);
  const run = nextRubricRun(runs);
  if (run === null) return { kind: "decided", runs };
  const tries = rows.filter((row) => row.run === run).length;
  if (tries >= rubric.triesPerRun) return { kind: "stuck", run };
  return { kind: "ask", run, try: tries + 1, runs };
}

/** The final project's item id in an attempt's form. */
export function projectIdOf(attempt: ExamAttemptRow, form: ExamForm): string {
  if (!form.project) throw new Error(`exam ${attempt.band} version ${attempt.version} has no final project`);
  return form.project;
}

/**
 * The code the learner handed in for the project during this attempt: the scored submission behind the recorded
 * answer, the one the exam graded (a run in the browser is never stored). Two tabs handing it in at once both store
 * a submission, and only one answer counts: the submission taken is the last one stored before that answer, with its
 * outcome. Null before the hand-in.
 */
export async function projectSubmission(db: Db, learner: Learner, attempt: ExamAttemptRow, projectId: string) {
  const response = (await examRepository.responses(db, learner.userId, attempt.id)).find(
    (row) => row.itemId === projectId,
  );
  if (!response) return null;
  const runs = await codeSubmissionRepository.listForItem(db, learner.userId, projectId, 20);
  return (
    runs.find(
      (row) =>
        row.context === "exam" &&
        row.passed === response.correct &&
        row.createdAt.getTime() >= attempt.startedAt.getTime() &&
        row.createdAt.getTime() <= response.createdAt.getTime(),
    ) ?? null
  );
}

/**
 * What the assessor reads for one run: the project's brief (its title and prompt, never its tests) and the code the
 * learner handed in for it during this attempt, the code its tests passed on. Null when no such code is stored.
 */
export async function rubricMessageOf(
  curriculum: Curriculum,
  db: Db,
  learner: Learner,
  attempt: ExamAttemptRow,
  form: ExamForm,
  lang: "en" | "it",
): Promise<{ code: string; brief: string; message: string } | null> {
  const projectId = projectIdOf(attempt, form);
  const item = examItemOf(curriculum, projectId);
  if (item?.kind !== "code_exercise") throw new Error(`exam project ${projectId} is not a code exercise`);
  const handedIn = await projectSubmission(db, learner, attempt, projectId);
  if (!handedIn?.passed || !handedIn.code) return null;
  const message = rubricMessage(
    { title: item.title[lang], brief: item.prompt[lang], code: handedIn.code, lang },
    rubricOf(attempt),
  );
  return { code: handedIn.code, brief: `${item.title[lang]}\n${item.prompt[lang]}`, message };
}

export type RubricTryOutcome =
  | { readonly kind: "held"; readonly met: boolean }
  | { readonly kind: "refused"; readonly problems: readonly RubricProblem[] }
  /** The same run and try was stored meanwhile (two gradings at once): that one counts. */
  | { readonly kind: "stale" };

/**
 * Checks one draft against the project's code (and its brief, which a note may not quote) and stores the try, held or
 * refused. `NO_ANSWER` stores a try the assessor did not answer: it counts like a refused draft, so an attempt never
 * takes more than six calls, whatever fails.
 */
export const NO_ANSWER = Symbol("no answer");

export async function storeRubricTry(
  db: Db,
  learner: Learner,
  attempt: ExamAttemptRow,
  ask: { readonly run: number; readonly try: number },
  draft: unknown,
  project: { readonly code: string; readonly brief: string },
): Promise<RubricTryOutcome> {
  const check: RubricDraftCheck =
    draft === NO_ANSWER
      ? { ok: false, problems: ["no_answer"] }
      : checkRubricDraft(draft, project.code, rubricOf(attempt), project.brief);
  const stored = await examRepository.recordRubricRun(db, learner.userId, {
    attemptId: attempt.id,
    run: ask.run,
    try: ask.try,
    rulesVersion: attempt.rulesVersion,
    ...(check.ok
      ? {
          outcome: check.run.met ? "met" : "not_met",
          criteria: check.run.criteria.map((entry) => ({ ...entry })),
          problems: null,
        }
      : { outcome: "invalid", criteria: null, problems: [...check.problems] }),
  });
  if (!stored) return { kind: "stale" };
  return check.ok ? { kind: "held", met: check.run.met } : { kind: "refused", problems: check.problems };
}
