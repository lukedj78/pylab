import { usdToEuros } from "@pylab/agent-kit";
import {
  AI_TRACK_BRANCHES_FROM,
  type Band,
  bandSchema,
  type JsonSchemaObject,
  type LearningPath,
  pathBands,
  type Skill,
  type Track,
} from "@pylab/contracts";
import { type Curriculum, EXAM_PARTS, type ExamForm, type Item, type Localized } from "@pylab/curriculum";
import {
  adminAuditRepository,
  aiProjectCallRepository,
  codeSubmissionRepository,
  type Db,
  type ExamAttemptRow,
  ExamConflictError,
  type ExamResponseRow,
  examRepository,
  getDb,
  lessonProgressRepository,
  practiceHistoryRepository,
  profileRepository,
} from "@pylab/db";
import {
  carriedSkills,
  EXAM_SKILLS,
  type ExamAnswers,
  type ExamRules,
  examRules,
  gradeExam,
  pickVersion,
  type RetakeStatus,
  RUBRIC_V1,
  type RubricEntry,
  retakeStatus,
  rubricDraftJsonSchemaOf,
  rubricDraftSchemaOf,
  rubricFeedback,
  rubricMaxCalls,
  type SkillVerdict,
} from "@pylab/exam";
import { aiTrackMap, pathForBand, pathHasContent } from "@pylab/paths";
import {
  canOpenAiTrack,
  type ExamReadiness,
  examReadiness,
  examReady,
  missedObjectives,
  type TrainingSession,
  trainingPlan,
} from "@pylab/progress-policy";
import type { RunResult } from "@pylab/sandbox";
import { AI_PROJECT_RUN_SHARE, AiServiceUnavailableError, aiGatewayFor, newAiProjectRun } from "./ai-project-token.ts";
import { aiProjectCapEur } from "./ai-spend.ts";
import { trackProductEvent } from "./analytics.ts";
import { loadCurriculum } from "./content.ts";
import { ASSESSOR_TIMEOUT_MS } from "./exam-assessor.ts";
import { examExists, examFormOf, examItemOf } from "./exam-forms.ts";
import {
  NO_ANSWER,
  projectIdOf,
  projectSubmission,
  type RubricAssessor,
  type RubricTryOutcome,
  rubricMessageOf,
  rubricOf,
  rubricPlan,
  rubricRunsOf,
  rubricVerdicts,
  storeRubricTry,
} from "./exam-rubric.ts";
import { type AdminActor, assertCan } from "./invites.ts";
import type { Learner } from "./learner.ts";
import { earnMilestones } from "./milestones.ts";
import {
  type CheckOptions,
  type ClientItem,
  clientItem,
  getExamEvidence,
  PracticeError,
  type PracticeOptions,
  statusError,
} from "./practice.ts";
import { gradingRequest, serverRunner } from "./sandbox.ts";
import { consumeDailyQuota, DailyLimitError } from "./usage-limits.ts";

/**
 * The level-up exam (US-13, US-14, boards E1–E3): a fixed form of the band's exam, picked when the attempt starts and
 * kept, so a reload resumes the same version. Three parts in order (reading code and concepts, writing code,
 * debugging), in P4–P5 a fourth, the final project (#166), the skills carried from an earlier attempt left out. Closed answers are checked against the key here;
 * code runs in the server sandbox against every test, hidden ones included, which never reach the browser. No tutor,
 * no hints, no right or wrong until the end. The last answer grades the attempt once, under the rules fixed at its
 * start (@pylab/exam); a promotion writes the earned band on the profile.
 */

type ExamOptions = PracticeOptions & {
  locale?: string;
  /**
   * The final project's assessor (#164). With it, grading a P4–P5 attempt asks it for the rubric's runs it still
   * needs; without it, such an attempt stays being assessed until the agent's `review_final_project` asks them.
   */
  assessor?: RubricAssessor;
  /**
   * When the caller's invocation ends (a serverless function's `maxDuration`): no assessor call starts unless it can
   * end before it, so none is cut off unpaid-for and uncounted. The page starts the rest in a new invocation.
   */
  deadline?: Date;
  log?: Pick<Console, "error" | "warn">;
  /**
   * Which exam: a band's on the Python ladder (the default) or the AI track's (#20). Pages of the AI exam pass "ai";
   * an attempt read by its id carries its own track.
   */
  track?: Track;
};

const trackOf = (options: ExamOptions): Track => options.track ?? "python";

/** The rules an attempt was started under, for its band and track. */
const rulesOf = (attempt: ExamAttemptRow) => examRules(attempt.band, attempt.rulesVersion, attempt.track);

const langOf = (locale: string | undefined): "en" | "it" => (locale === "it" ? "it" : "en");

const BANDS = bandSchema.options;

/** The band an exam promotes to; null above P5. */
export function nextBand(band: Band): Band | null {
  return BANDS[BANDS.indexOf(band) + 1] ?? null;
}

/** The top of the scale: its exam completes the scale instead of promoting. */
const TOP_BAND: Band = BANDS[BANDS.length - 1] as Band;

/** The band an exam is about reaching: the next one, or for the top band's exam, that same band, now completed. */
const examTarget = (band: Band): Band => nextBand(band) ?? band;

/**
 * Whether the learner passed the exam of the top band, which completes the scale. The earned band cannot say so: P5 is
 * also earned by passing P4's exam, and then the P5 path is still ahead.
 */
async function scaleCompleted(db: Db, userId: string): Promise<boolean> {
  return (await examRepository.finished(db, userId, TOP_BAND)).some((attempt) => attempt.promoted);
}

const bandRank = (band: Band | null | undefined) => (band ? BANDS.indexOf(band) : -1);

export type ExamPart = 1 | 2 | 3 | 4;

/** The exam's parts as E1 lists them: what each asks and what it needs. */
export type ExamPartInfo = {
  readonly part: ExamPart;
  readonly skills: readonly Skill[];
  readonly items: number;
  readonly minutes: number;
  /** Part 1: the share right needed; parts 2 and 3: exercises (or bugs) that must pass; part 4: rubric criteria met. */
  readonly needed: number;
};

/** P4–P5: how the final project is judged (E1's "The final project"): its tests, then the rubric's criteria. */
export type ExamProjectInfo = {
  /** Writing code passes with this many exercises of `of`, and the project. */
  readonly exercises: { readonly required: number; readonly of: number };
  /** A run of the rubric is met with `required` of its `criteria`. */
  readonly rubric: { readonly required: number; readonly criteria: number };
};

export type ExamIntro = {
  readonly band: Band;
  readonly target: Band;
  /** The parts asked (a part whose skills are all carried is left out). */
  readonly parts: readonly ExamPartInfo[];
  /** Null when the exam asks no final project (P1–P3, or writing code carried). */
  readonly project: ExamProjectInfo | null;
  readonly carried: readonly Skill[];
  readonly minutes: number;
  readonly retakeAfterDays: number;
  readonly partialValidDays: number;
};

export type ExamStatus =
  /** No path yet: the placement test or "Start from P1" first. */
  | { readonly kind: "no_path" }
  /** This band's exam is not written yet. */
  | { readonly kind: "no_exam"; readonly band: Band }
  /** The band was already earned by exam; `completed` for the top band's exam, which completes the scale. */
  | { readonly kind: "passed"; readonly band: Band; readonly earned: Band; readonly completed: boolean }
  /** Some step of the path is not done yet. */
  | { readonly kind: "not_ready"; readonly band: Band; readonly intro: ExamIntro }
  /** A failed attempt and the wait before the next is not over. */
  | {
      readonly kind: "retake_closed";
      readonly band: Band;
      readonly intro: ExamIntro;
      readonly opensOn: Date;
      readonly sessionsMissing: number;
    }
  | { readonly kind: "in_progress"; readonly band: Band; readonly intro: ExamIntro; readonly attemptId: string }
  /** Every answer is in and the final project's rubric has not decided yet (#164): no result, no new attempt. */
  | { readonly kind: "assessing"; readonly band: Band; readonly intro: ExamIntro; readonly attemptId: string }
  | { readonly kind: "ready"; readonly band: Band; readonly intro: ExamIntro; readonly retake: boolean };

/** The items an attempt asks, part by part, carried skills left out. */
type AskedPart = {
  readonly part: ExamPart;
  readonly skills: readonly Skill[];
  readonly minutes: number;
  readonly items: readonly string[];
  /** The final project (part 4): one item, the form's project. */
  readonly project: boolean;
};

function askedParts(form: ExamForm, carried: readonly Skill[]): AskedPart[] {
  const held = new Set(carried);
  return EXAM_PARTS.flatMap((part): AskedPart[] => {
    const skills = part.skills.filter((skill) => !held.has(skill));
    if (skills.length === 0) return [];
    if (part.project) {
      return form.project
        ? [{ part: part.part, skills, minutes: part.minutes, items: [form.project], project: true }]
        : [];
    }
    const items = skills.flatMap((skill) => form.items[skill]);
    return [{ part: part.part, skills, minutes: part.minutes, items, project: false }];
  });
}

function neededFor(part: ExamPart, rules: ExamRules): number {
  if (part === 1) return rules.closedThreshold;
  if (part === 2) return rules.writeCode.required;
  if (part === 3) return rules.debug.required;
  return rules.rubric?.required ?? 0;
}

function introOf(band: Band, target: Band, form: ExamForm, carried: readonly Skill[], rules: ExamRules): ExamIntro {
  const asked = askedParts(form, carried);
  const parts = asked.map(
    (part): ExamPartInfo => ({
      part: part.part,
      skills: part.skills,
      items: part.items.length,
      minutes: part.minutes,
      needed: neededFor(part.part, rules),
    }),
  );
  const project =
    rules.rubric && asked.some((part) => part.project)
      ? {
          exercises: { required: rules.writeCode.required, of: rules.writeCode.of },
          rubric: { required: rules.rubric.required, criteria: rules.rubric.criteria.length },
        }
      : null;
  return {
    band,
    target,
    parts,
    project,
    carried,
    minutes: parts.reduce((sum, part) => sum + part.minutes, 0),
    retakeAfterDays: rules.retakeAfterDays,
    partialValidDays: rules.partialValidDays,
  };
}

function itemOrThrow(curriculum: Curriculum, id: string): Item {
  const item = examItemOf(curriculum, id);
  if (!item) throw new Error(`exam item ${id} is missing`);
  return item;
}

function formOrThrow(curriculum: Curriculum, band: Band, version: number, track: Track = "python"): ExamForm {
  const form = examFormOf(curriculum, band, version, track);
  if (!form) throw new Error(`exam ${track === "ai" ? "AI" : band} has no version ${version}`);
  return form;
}

const skillOf = (form: ExamForm, itemId: string): Skill => {
  // The final project is part of writing code.
  if (itemId === form.project) return "write_code";
  const skill = EXAM_SKILLS.find((candidate) => form.items[candidate].includes(itemId));
  if (!skill) throw new Error(`exam item ${itemId} is not in this form`);
  return skill;
};

/** Where an attempt is: the part under way, its items, and when its time runs out. */
function stateOf(curriculum: Curriculum, attempt: ExamAttemptRow, rows: readonly ExamResponseRow[]) {
  const form = formOrThrow(curriculum, attempt.band, attempt.version, attempt.track);
  const parts = askedParts(form, attempt.carried);
  const answered = new Map(rows.map((row) => [row.itemId, row]));
  const index = parts.findIndex((part) => part.items.some((id) => !answered.has(id)));
  const total = parts.reduce((sum, part) => sum + part.items.length, 0);
  if (index === -1) return { form, parts, answered, total, current: null };
  const current = parts[index] as AskedPart;
  // A part starts when the one before it ends (its last answer); the first when the attempt starts.
  const before = parts.slice(0, index).flatMap((part) => part.items);
  const startedAt = before.reduce(
    (latest, id) => Math.max(latest, answered.get(id)?.createdAt.getTime() ?? 0),
    attempt.startedAt.getTime(),
  );
  return {
    form,
    parts,
    answered,
    total,
    current: { ...current, index, endsAt: new Date(startedAt + current.minutes * 60_000) },
  };
}

/**
 * The attempt graded from its answers and its rubric runs so far (the verdicts of the runs that held, in order), under
 * the rules version it started with. A P4–P5 attempt whose rubric has not decided yet is `needs_rubric` or
 * `third_run`, never an error.
 */
function gradeOf(
  attempt: ExamAttemptRow,
  form: ExamForm,
  answered: ReadonlyMap<string, ExamResponseRow>,
  rubricRuns: readonly boolean[] = [],
) {
  const carried = new Set<Skill>(attempt.carried);
  const answers: { -readonly [K in keyof ExamAnswers]?: ExamAnswers[K] } = {};
  const correct = (id: string) => answered.get(id)?.correct === true;
  for (const skill of ["read_code", "concepts"] as const) {
    if (carried.has(skill)) continue;
    const ids = form.items[skill];
    answers[skill] = { kind: "closed", correct: ids.filter(correct).length, total: ids.length };
  }
  for (const skill of ["write_code", "debug"] as const) {
    if (carried.has(skill)) continue;
    answers[skill] = { kind: "code", passed: form.items[skill].map(correct) };
  }
  if (!carried.has("write_code") && rulesOf(attempt).finalProject) {
    // The project's tests decide first; its rubric is asked only when they passed (gradeExam). One stored run is not
    // a verdict yet: the second is still to come.
    const project = answered.get(projectIdOf(attempt, form));
    answers.project = {
      testsPassed: project?.correct === true,
      rubric: rubricRuns.length >= 2 ? [...rubricRuns] : [],
    };
  }
  return gradeExam(attempt.band, answers, {
    carried: attempt.carried,
    rulesVersion: attempt.rulesVersion,
    track: attempt.track,
  });
}

/** The verdicts of an attempt's rubric runs that held, as stored. */
async function storedRubric(learner: Learner, attempt: ExamAttemptRow, db: Db) {
  return rubricVerdicts(await examRepository.rubricRuns(db, learner.userId, attempt.id));
}

/**
 * How long a grading holds an attempt's assessment before another may take it over: one assessor call and a margin. It
 * is renewed before each call, so a grading that dies (a function stopped mid-call) frees the attempt this long after.
 */
export const ASSESSMENT_LEASE_MS = ASSESSOR_TIMEOUT_MS + 30_000;

/** A lease on an attempt's assessment, held by this grading: renewed before each call, released at the end. */
type AssessmentLease = { renew(): Promise<boolean>; release(): Promise<void> };

const clockOf = (options: ExamOptions) => () => options.now ?? new Date();

/** Takes the lease of an open attempt's assessment, or null when another grading holds it. */
async function holdAssessment(
  learner: Learner,
  attemptId: string,
  db: Db,
  options: ExamOptions,
): Promise<AssessmentLease | null> {
  const clock = clockOf(options);
  const end = () => new Date(clock().getTime() + ASSESSMENT_LEASE_MS);
  let held = await examRepository.claimAssessment(db, learner.userId, attemptId, end(), clock());
  if (!held) return null;
  return {
    async renew() {
      if (!held) return false;
      held = await examRepository.renewAssessment(db, learner.userId, attemptId, held, end());
      return held !== null;
    },
    async release() {
      if (held) await examRepository.releaseAssessment(db, learner.userId, attemptId, held);
      held = null;
    },
  };
}

/**
 * Asks the assessor for the rubric runs an attempt still needs, one by one, each stored before the next: two, a third
 * when they disagree, a refused draft once more. Stops, leaving the attempt being assessed, when the assessor does
 * not answer, a run is refused twice, or the lease is lost; the first two are logged as errors. Never more than six
 * calls for one attempt.
 */
async function driveRubric(
  learner: Learner,
  attempt: ExamAttemptRow,
  form: ExamForm,
  assessor: RubricAssessor,
  lease: AssessmentLease,
  options: ExamOptions & { db: Db },
) {
  const { db } = options;
  const curriculum = await loadCurriculum({ ...options, db });
  const log = options.log ?? console;
  const rubric = rubricOf(attempt);
  for (let call = 0; call < rubricMaxCalls(rubric); call++) {
    const plan = rubricPlan(await examRepository.rubricRuns(db, learner.userId, attempt.id), rubric);
    if (plan.kind === "decided") return;
    if (plan.kind === "stuck") {
      log.error(`[exam] rubric run ${plan.run} of attempt ${attempt.id} refused twice: the attempt stays assessed`);
      return;
    }
    const request = await rubricMessageOf(curriculum, db, learner, attempt, form, langOf(options.locale));
    if (!request) {
      log.error(`[exam] attempt ${attempt.id} has no handed-in project to assess`);
      return;
    }
    if (options.deadline && clockOf(options)().getTime() + ASSESSOR_TIMEOUT_MS > options.deadline.getTime()) return;
    // Another grading took the attempt over (this one ran past its lease): it asks the rest.
    if (!(await lease.renew())) return;
    let draft: unknown;
    try {
      draft = await assessor({
        attemptId: attempt.id,
        userId: learner.userId,
        run: plan.run,
        try: plan.try,
        message: request.message,
        outputSchema: rubricDraftSchemaOf(rubric),
      });
    } catch (error) {
      log.error(
        `[exam] the assessor did not answer run ${plan.run} try ${plan.try} of attempt ${attempt.id} (${error instanceof Error ? error.message : "error"})`,
      );
      // Stored as a try, so the calls stay bounded; the next grading asks the next try.
      await storeRubricTry(db, learner, attempt, plan, NO_ANSWER, request);
      return;
    }
    const outcome = await storeRubricTry(db, learner, attempt, plan, draft, request);
    if (outcome.kind === "refused") {
      log.warn(`[exam] rubric run ${plan.run} try ${plan.try} refused: ${outcome.problems.join(", ")}`);
    }
  }
}

/**
 * The end of an attempt: graded and marked finished, once; a promotion is then written on the profile. A P4–P5
 * attempt whose rubric has not decided is left open (`assessing`). With an assessor, the runs it still needs are asked
 * first, under the attempt's lease: when another grading holds it, this one leaves the asking to it.
 */
async function finishAttempt(
  learner: Learner,
  attempt: ExamAttemptRow,
  form: ExamForm,
  answered: ReadonlyMap<string, ExamResponseRow>,
  options: ExamOptions,
) {
  const db = options.db ?? getDb();
  let verdict = gradeOf(attempt, form, answered, await storedRubric(learner, attempt, db));
  if (verdict.status !== "decided" && options.assessor) {
    const lease = await holdAssessment(learner, attempt.id, db, options);
    if (lease) {
      try {
        await driveRubric(learner, attempt, form, options.assessor, lease, { ...options, db });
      } finally {
        await lease.release();
      }
      verdict = gradeOf(attempt, form, answered, await storedRubric(learner, attempt, db));
    }
  }
  // The rubric has not decided: the attempt stays open, being assessed, and is graded again on the next read.
  if (verdict.status !== "decided") return "assessing" as const;
  const finished = await examRepository.finish(db, learner.userId, attempt.id, {
    promoted: verdict.promoted,
    passedNow: verdict.passedNow,
    verdict: { rulesVersion: verdict.rulesVersion, skills: verdict.skills },
  });
  if (finished) await applyPromotion(learner, finished, options, true);
  return "finished" as const;
}

/**
 * A promoted attempt's effect on the profile: the earned band (and the overall band, never lowered), the next path
 * when its lessons exist, and `exam_passed`. Idempotent: it acts only while the earned band is below the target, so
 * it also repairs a promotion whose profile write was lost after the finish (every read of the exam calls it), and
 * the event goes out once, with the write that earns the band.
 *
 * The top band's exam (P5) completes the scale: there is no next band or path. Its promotion earns P5 if the learner
 * only reached it by the placement test; a learner who already earned P5 with the P4 exam has nothing to write, so the
 * event goes out once, when the attempt is finished (`fresh`), and the completion itself is the passed attempt.
 */
async function applyPromotion(learner: Learner, attempt: ExamAttemptRow, options: ExamOptions, fresh = false) {
  if (!attempt.promoted || !attempt.finishedAt) return;
  // The AI track's exam earns no band (#20): passing it completes the track, which reads the passed attempt itself.
  if (attempt.track === "ai") {
    if (!fresh) return;
    const db = options.db ?? getDb();
    const past = await examRepository.finished(db, learner.userId, attempt.band, "ai");
    await trackProductEvent("ai_exam_passed", learner.userId, {
      attemptId: attempt.id,
      retake: past.length > 1,
      duration_seconds: Math.max(0, Math.round((attempt.finishedAt.getTime() - attempt.startedAt.getTime()) / 1000)),
    });
    return;
  }
  const target = examTarget(attempt.band);
  const completes = target === attempt.band;
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const profile = await profileRepository.get(db, learner.userId);
  if (bandRank(profile?.earnedBand) >= bandRank(target) && !(completes && fresh)) return;
  const path = completes ? null : pathForBand(target);
  if (bandRank(profile?.earnedBand) < bandRank(target)) {
    await profileRepository.upsert(db, learner.userId, {
      earnedBand: target,
      overallBand: bandRank(profile?.overallBand) >= bandRank(target) ? (profile?.overallBand ?? target) : target,
      ...(path && pathHasContent(curriculum, path) ? { currentPath: path } : {}),
    });
  }
  const past = await examRepository.finished(db, learner.userId, attempt.band);
  await trackProductEvent("exam_passed", learner.userId, {
    target,
    completes_scale: completes,
    retake: past.length > 1,
    duration_seconds: Math.max(0, Math.round((attempt.finishedAt.getTime() - attempt.startedAt.getTime()) / 1000)),
    locale: options.locale ?? "en",
  });
  // The band just earned is the level milestone (#69): stored now, not at the next practice action. Never throws.
  await earnMilestones(learner, { db });
}

/** The learner's last finished attempt, with a lost promotion write repaired. */
async function lastFinishedAttempt(learner: Learner, options: ExamOptions) {
  const db = options.db ?? getDb();
  const last = await examRepository.lastFinished(db, learner.userId, trackOf(options));
  if (last) await applyPromotion(learner, last, { ...options, db });
  return last;
}

/**
 * The open attempt and its state; one whose last answer was stored but whose finish was lost is finished here, and
 * one waiting for its rubric is graded again (`assessing` while it still waits).
 */
async function openAttempt(learner: Learner, options: ExamOptions) {
  const db = options.db ?? getDb();
  const open = await examRepository.open(db, learner.userId, trackOf(options));
  if (!open) return null;
  const curriculum = await loadCurriculum({ ...options, db });
  const rows = await examRepository.responses(db, learner.userId, open.id);
  const state = stateOf(curriculum, open, rows);
  if (!state.current) {
    const end = await finishAttempt(learner, open, state.form, state.answered, { ...options, db });
    if (end === "finished") return null;
  }
  return { attempt: open, rows, state, assessing: !state.current };
}

/**
 * Practice sessions since a moment: the days with graded practice items (exam and placement runs left out). With
 * `objectives`, only practice on those objectives counts: the sessions on the objectives an exam missed (PRD).
 */
async function practiceDaysSince(
  learner: Learner,
  since: Date,
  options: ExamOptions,
  objectives?: ReadonlySet<string>,
) {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const outcomes = await practiceHistoryRepository.outcomesSince(db, learner.userId, since);
  return new Set(
    outcomes
      .filter((outcome) => curriculum.getItem(outcome.itemId) !== undefined)
      .filter((outcome) => !objectives || objectives.has(curriculum.getItem(outcome.itemId)?.objective ?? ""))
      .map((outcome) => outcome.at.toISOString().slice(0, 10)),
  ).size;
}

/** The objectives a finished attempt missed: those of its wrong answers in the skills it did not pass. */
async function missedBy(learner: Learner, attempt: ExamAttemptRow, options: ExamOptions): Promise<string[]> {
  if (attempt.promoted) return [];
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const rows = await examRepository.responses(db, learner.userId, attempt.id);
  const form = formOrThrow(curriculum, attempt.band, attempt.version, attempt.track);
  const verdict = gradeOf(
    attempt,
    form,
    new Map(rows.map((row) => [row.itemId, row])),
    await storedRubric(learner, attempt, db),
  );
  if (verdict.status !== "decided") throw new Error(`exam attempt ${attempt.id} is finished but its grade is not`);
  const failed = EXAM_SKILLS.filter((skill) => !verdict.skills[skill].passed);
  const asked = new Set(rows.map((row) => row.itemId));
  // In the order the exam asks them, so the objectives to train follow the exam's own order.
  const answers = [...EXAM_SKILLS.flatMap((skill) => form.items[skill]), ...(form.project ? [form.project] : [])]
    .filter((id) => asked.has(id))
    .map((id) => {
      const row = rows.find((entry) => entry.itemId === id);
      // The final project counts as missed when its tests failed or the rubric was not met (when it was judged).
      const project = id === form.project ? verdict.skills.write_code.project : undefined;
      const correct = project ? project.testsPassed && project.rubric === "met" : row?.correct === true;
      return { objective: itemOrThrow(curriculum, id).objective, skill: skillOf(form, id), correct };
    });
  const missed = missedObjectives(answers, failed);
  // Every item is answered before an attempt finishes; should one not be, the failed skills' objectives stand in, so
  // the sessions (and the retry they open) never wait on an empty list.
  if (missed.length > 0 || failed.length === 0) return missed;
  return [...new Set(failed.flatMap((skill) => form.items[skill]).map((id) => itemOrThrow(curriculum, id).objective))];
}

/** What the past attempts at a band leave to the next one: the versions seen, the carried skills, the retake gate. */
async function historyOf(learner: Learner, band: Band, now: Date, options: ExamOptions) {
  const db = options.db ?? getDb();
  const track = trackOf(options);
  const rules = examRules(band, undefined, track);
  const past = await examRepository.finished(db, learner.userId, band, track);
  const carried = carriedSkills(
    band,
    past.map((row) => ({
      finishedAt: row.finishedAt ?? row.startedAt,
      version: row.version,
      passedNow: row.passedNow ?? [],
    })),
    now,
    rules,
  );
  const last = past.at(-1);
  let retake: RetakeStatus = { open: true };
  let missed: string[] = [];
  let sessionsSince = 0;
  if (last && !last.promoted && last.finishedAt) {
    missed = await missedBy(learner, last, options);
    sessionsSince = await practiceDaysSince(learner, last.finishedAt, options, new Set(missed));
    retake = retakeStatus(band, { finishedAt: last.finishedAt, sessionsSince }, now, rules);
  }
  return { past, carried, retake, rules, missed, sessionsSince };
}

/**
 * E1 of the AI track's exam (#20): closed until the track is open (`no_path`), not written yet, passed once an
 * attempt was, not ready until A1–A4 are done (A5 is optional), then ready or waiting for a retake like a band's exam.
 * Its band is the one the track leaves from; passing it earns no band.
 */
async function aiExamStatus(
  learner: Learner,
  curriculum: Curriculum,
  earnedBand: Band | null,
  now: Date,
  options: ExamOptions & { db: Db },
): Promise<ExamStatus> {
  const band = AI_TRACK_BRANCHES_FROM;
  if (!canOpenAiTrack(earnedBand)) return { kind: "no_path" };
  if (!examExists(curriculum, band, "ai")) return { kind: "no_exam", band };
  const { past, carried, retake, rules } = await historyOf(learner, band, now, options);
  if (past.some((attempt) => attempt.promoted)) return { kind: "passed", band, earned: band, completed: true };
  const intro = introOf(band, band, formOrThrow(curriculum, band, 1, "ai"), carried, rules);
  const lessons = await lessonProgressRepository.list(options.db, learner.userId);
  const completed = new Set(lessons.filter((row) => row.completedAt).map((row) => row.lessonId));
  if (!aiTrackMap(curriculum, completed).examOpen) return { kind: "not_ready", band, intro };
  if (!retake.open) {
    return { kind: "retake_closed", band, intro, opensOn: retake.opensOn, sessionsMissing: retake.sessionsMissing };
  }
  return { kind: "ready", band, intro, retake: past.length > 0 };
}

/** Whether the learner passed the AI track's exam (#20): the track is then completed. */
export async function aiExamPassed(learner: Learner, options: PracticeOptions = {}): Promise<boolean> {
  const db = options.db ?? getDb();
  const past = await examRepository.finished(db, learner.userId, AI_TRACK_BRANCHES_FROM, "ai");
  return past.some((attempt) => attempt.promoted);
}

/** E1: where the learner stands with the exam of their path's band (or, with `track` "ai", the AI track's exam). */
export async function getExamStatus(learner: Learner, options: ExamOptions = {}): Promise<ExamStatus> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const curriculum = await loadCurriculum({ ...options, db });
  const open = await openAttempt(learner, { ...options, db });
  await lastFinishedAttempt(learner, { ...options, db });
  const profile = await profileRepository.get(db, learner.userId);
  if (open) {
    const { attempt } = open;
    const target = attempt.track === "ai" ? attempt.band : examTarget(attempt.band);
    const intro = introOf(attempt.band, target, open.state.form, attempt.carried, rulesOf(attempt));
    return { kind: open.assessing ? "assessing" : "in_progress", band: attempt.band, intro, attemptId: attempt.id };
  }
  if (trackOf(options) === "ai")
    return aiExamStatus(learner, curriculum, profile?.earnedBand ?? null, now, { ...options, db });
  const path: LearningPath | null = profile?.currentPath ?? null;
  if (!path) return { kind: "no_path" };
  const band = pathBands(path).from;
  const target = examTarget(band);
  const completes = target === band;
  // The top band's exam completes the scale: it is passed once an attempt at it was, whatever band was earned before.
  if (completes && (await scaleCompleted(db, learner.userId))) {
    return { kind: "passed", band, earned: band, completed: true };
  }
  if (!examExists(curriculum, band)) {
    // A learner who has just earned this band (the next path is open but its exam is not written) sees the level
    // earned, not "not ready". The top band is earned before its path starts: nothing to show there.
    if (!completes && profile?.earnedBand === band) {
      return { kind: "passed", band, earned: profile.earnedBand, completed: false };
    }
    return { kind: "no_exam", band };
  }
  if (!completes && profile?.earnedBand && bandRank(profile.earnedBand) >= bandRank(target)) {
    return { kind: "passed", band, earned: profile.earnedBand, completed: false };
  }
  const { past, carried, retake, rules } = await historyOf(learner, band, now, { ...options, db });
  // The intro shows the parts of version 1: every version has the same shape.
  const intro = introOf(band, target, formOrThrow(curriculum, band, 1), carried, rules);
  const lessons = await lessonProgressRepository.list(db, learner.userId);
  const records = lessons.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt }));
  if (!examReady(curriculum, path, records)) return { kind: "not_ready", band, intro };
  if (!retake.open) {
    return { kind: "retake_closed", band, intro, opensOn: retake.opensOn, sessionsMissing: retake.sessionsMissing };
  }
  return { kind: "ready", band, intro, retake: past.length > 0 };
}

/**
 * The exam card at the end of the path (D1) and on Today once the path is finished (C1), US-13. Its three states are
 * locked (with the readiness: objectives backed by verified results, modules finished), ready (or under way), and the
 * date a new attempt opens after a failed one. A band whose exam is not written yet, or already earned, says so.
 */
export type ExamCard =
  /** No path yet. */
  | { readonly kind: "none" }
  | { readonly kind: "locked"; readonly band: Band; readonly readiness: ExamReadiness }
  | {
      readonly kind: "ready";
      readonly band: Band;
      readonly retake: boolean;
      /** The path's objectives backed by server-verified results, as on the locked card. */
      readonly objectives: ExamReadiness["objectives"];
    }
  | { readonly kind: "in_progress"; readonly band: Band }
  | { readonly kind: "retry"; readonly band: Band; readonly opensOn: Date; readonly sessionsMissing: number }
  | { readonly kind: "passed"; readonly band: Band; readonly earned: Band; readonly completed: boolean }
  /** Every module finished, but this band's exam is not written yet. */
  | { readonly kind: "soon"; readonly band: Band };

/**
 * How ready the learner is: the modules finished open the exam (#28), and only objectives whose evidence the server
 * graded count (PRD Decisions 6, `getExamEvidence`): browser-graded checks and items whose solution was shown stay out.
 */
async function readinessOf(learner: Learner, path: LearningPath, options: ExamOptions & { db: Db }) {
  const [curriculum, lessons, evidence] = await Promise.all([
    loadCurriculum(options),
    lessonProgressRepository.list(options.db, learner.userId),
    getExamEvidence(learner, options),
  ]);
  const verified = new Set(evidence.flatMap((record) => (record.state === "evidenced" ? [record.objective.id] : [])));
  return examReadiness(
    curriculum,
    path,
    lessons.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt })),
    verified,
  );
}

export async function getExamCard(learner: Learner, options: ExamOptions = {}): Promise<ExamCard> {
  const db = options.db ?? getDb();
  const status = await getExamStatus(learner, { ...options, db, track: "python" });
  if (status.kind === "no_path") return { kind: "none" };
  if (status.kind === "passed") {
    return { kind: "passed", band: status.band, earned: status.earned, completed: status.completed };
  }
  if (status.kind === "in_progress" || status.kind === "assessing") return { kind: "in_progress", band: status.band };
  if (status.kind === "retake_closed") {
    return { kind: "retry", band: status.band, opensOn: status.opensOn, sessionsMissing: status.sessionsMissing };
  }
  const path = (await profileRepository.get(db, learner.userId))?.currentPath;
  if (!path) return { kind: "none" };
  const readiness = await readinessOf(learner, path, { ...options, db });
  if (status.kind === "ready") {
    return { kind: "ready", band: status.band, retake: status.retake, objectives: readiness.objectives };
  }
  if (status.kind === "no_exam" && readiness.ready) return { kind: "soon", band: status.band };
  return { kind: "locked", band: status.band, readiness };
}

/** "Start the exam" on E1: a new attempt on a version not seen yet, or the open one (a second tab, a double click). */
export async function startExam(learner: Learner, options: ExamOptions & { seed?: number } = {}) {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const status = await getExamStatus(learner, { ...options, db });
  if (status.kind === "in_progress" || status.kind === "assessing") return { attemptId: status.attemptId };
  if (status.kind !== "ready") throw new PracticeError("not_reachable", `the exam is not open (${status.kind})`);
  const track = trackOf(options);
  const { past, carried, rules } = await historyOf(learner, status.band, now, { ...options, db });
  const version = pickVersion(
    status.band,
    past.map((row) => row.version),
    options.seed ?? Math.floor(Math.random() * 1_000_000),
    rules,
  );
  const curriculum = await loadCurriculum({ ...options, db });
  const { attempt, created } = await examRepository.start(db, learner.userId, {
    band: status.band,
    track,
    version,
    rulesVersion: rules.version,
    carried,
    formContentVersion:
      curriculum.formVersionOf({ band: status.band, version, ...(track === "ai" ? { track } : {}) }) ?? null,
  });
  // The AI exam's own events are its project's (ai_project_started, ai_project_submitted) and ai_exam_passed (#21).
  if (created && track === "python") {
    await trackProductEvent("exam_started", learner.userId, {
      target: status.intro.target,
      retake: past.length > 0,
      locale: options.locale ?? "en",
    });
  }
  return { attemptId: attempt.id };
}

/** The exam item as the page gets it: never a key, a solution or a hidden test. */
export type ExamView =
  | { readonly kind: "none" }
  /** Every answer is in and the final project's rubric is being decided (E2, "Assessment in progress"). */
  | { readonly kind: "assessing"; readonly assessment: ExamAssessment }
  | {
      readonly kind: "item";
      readonly attemptId: string;
      /** The Python ladder's exam, or the AI track's (#20). */
      readonly track: Track;
      readonly band: Band;
      readonly target: Band;
      readonly item: ClientItem;
      readonly skill: Skill;
      /** The part under way (1–4 as on E1), its place among the parts asked, and when its suggested time ends. */
      readonly part: ExamPart;
      readonly partIndex: number;
      readonly parts: number;
      /** The parts asked, in order (the steps above the final project). */
      readonly partsAsked: readonly ExamPart[];
      /** The final project (part 4): one longer exercise with a brief, judged by its tests and the rubric. */
      readonly project: boolean;
      /**
       * The AI exam's project (#20): it calls a real model, its Run goes to the server, and the attempt's spend is capped.
       * Spent so far and the cap, in euros; Runs may use `runShare` of the cap, the rest is kept for the hand-in.
       */
      readonly aiProject: { readonly spentEur: number; readonly capEur: number; readonly runShare: number } | null;
      readonly endsAt: Date;
      /** The part's items in order, and which are handed in (never whether they were right). */
      readonly items: readonly { readonly id: string; readonly done: boolean }[];
      readonly position: number;
      readonly answered: number;
      readonly total: number;
    };

/**
 * E2: the item the open attempt asks now. In a code part the learner may pick any exercise not handed in yet
 * (`itemId`); a closed part goes in order.
 */
export async function getExamView(
  learner: Learner,
  options: ExamOptions & { itemId?: string } = {},
): Promise<ExamView> {
  const db = options.db ?? getDb();
  const open = await openAttempt(learner, { ...options, db });
  if (!open) return { kind: "none" };
  const curriculum = await loadCurriculum(options);
  const { attempt, state } = open;
  const current = state.current;
  if (!current) {
    const assessment = await assessmentOf(learner, attempt, state.form, { ...options, db });
    return assessment ? { kind: "assessing", assessment } : { kind: "none" };
  }
  const pending = current.items.filter((id) => !state.answered.has(id));
  const closed = current.part === 1;
  const itemId =
    !closed && options.itemId && pending.includes(options.itemId) ? options.itemId : (pending[0] as string);
  const aiProject =
    attempt.track === "ai" && current.project
      ? {
          spentEur: usdToEuros(await aiProjectCallRepository.spent(db, learner.userId, attempt.id)),
          capEur: await aiProjectCapEur(db),
          runShare: AI_PROJECT_RUN_SHARE,
        }
      : null;
  return {
    kind: "item",
    attemptId: attempt.id,
    track: attempt.track,
    band: attempt.band,
    target: attempt.track === "ai" ? attempt.band : examTarget(attempt.band),
    item: clientItem(itemOrThrow(curriculum, itemId)),
    skill: skillOf(state.form, itemId),
    part: current.part,
    partIndex: current.index + 1,
    parts: state.parts.length,
    partsAsked: state.parts.map((part) => part.part),
    project: current.project,
    aiProject,
    endsAt: current.endsAt,
    items: current.items.map((id) => ({ id, done: state.answered.has(id) })),
    position: current.items.indexOf(itemId) + 1,
    answered: state.answered.size,
    total: state.total,
  };
}

export type ExamAnswer =
  | { readonly attemptId: string; readonly itemId: string; readonly kind: "choice"; readonly choice: number }
  | { readonly attemptId: string; readonly itemId: string; readonly kind: "code"; readonly code: string };

/**
 * One answer to an item of the part under way, final: a closed choice, or code handed in. Anything else (an old tab,
 * a forged id, an item of another part) is refused as stale; right or wrong is never told back. The last answer
 * grades and finishes the attempt.
 */
export async function answerExam(
  learner: Learner,
  answer: ExamAnswer,
  options: CheckOptions & ExamOptions = {},
): Promise<{ done: boolean; assessing?: boolean; capReached?: boolean; track?: "ai" }> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const attempt = await examRepository.get(db, learner.userId, answer.attemptId);
  if (!attempt || attempt.finishedAt) throw new PracticeError("not_found", "no open exam attempt");
  const rows = await examRepository.responses(db, learner.userId, attempt.id);
  const state = stateOf(curriculum, attempt, rows);
  const current = state.current;
  if (!current?.items.includes(answer.itemId) || state.answered.has(answer.itemId)) {
    throw new PracticeError("conflict", "stale answer");
  }
  const item = itemOrThrow(curriculum, answer.itemId);
  const skill = skillOf(state.form, item.id);
  // The AI exam's project (#20): its hand-in calls the real model, through PyLab's endpoint, with a token of its own.
  const aiRun =
    attempt.track === "ai" && item.id === state.form.project
      ? newAiProjectRun({ attemptId: attempt.id, userId: learner.userId, phase: "hand_in" }, options.now)
      : null;

  let correct: boolean;
  let choice: number | null = null;
  let tests: { passed: number; total: number } | null = null;
  let capReached = false;
  if (item.kind === "multiple_choice" || item.kind === "predict_output") {
    if (answer.kind !== "choice") throw new PracticeError("bad_request", "a closed item takes a choice");
    if (!Number.isInteger(answer.choice) || answer.choice < 0 || answer.choice >= item.options.length) {
      throw new PracticeError("bad_request", "choice out of range");
    }
    choice = answer.choice;
    correct = answer.choice === item.answer;
  } else {
    if (answer.kind !== "code") throw new PracticeError("bad_request", "a code item takes code");
    if (typeof answer.code !== "string" || answer.code.length > 100_000) {
      throw new PracticeError("bad_request", "code too long");
    }
    // Not the practice cap (it must never leave an exam unfinishable) but a cap of its own: an attempt needs six
    // runs, and the cap stops a script handing the same item in again and again, alone or in parallel tabs.
    const quota = await consumeDailyQuota(learner, "exam_run", { ...options, db });
    if (!quota.allowed) throw new DailyLimitError("exam_run", quota.limit);
    // When the sandbox itself fails, run() throws: nothing is recorded and the hand-in can be tried again. A
    // "crashed" result is the learner's own program dying (os._exit, the memory limit): a failed hand-in like any other.
    const runner = options.runner ?? serverRunner();
    const result: RunResult = await runner.run(
      gradingRequest(item, answer.code),
      aiRun ? { aiGateway: aiGatewayFor(aiRun.token) } : {},
    );
    if (aiRun) {
      // A call the provider did not answer leaves no outcome: nothing is stored, and the learner hands in again.
      const calls = await aiProjectCallRepository.run(db, learner.userId, aiRun.runId);
      if (calls.failed > 0) throw new AiServiceUnavailableError();
      capReached = calls.refused > 0;
    }
    const results = item.tests.map((test) => ({
      name: test.name,
      passed: result.tests.find((run) => run.name === test.name)?.passed === true,
    }));
    correct = result.allPassed && results.every((test) => test.passed);
    tests = { passed: results.filter((test) => test.passed).length, total: results.length };
    // Another tab handed this in while it ran: that answer counts, this run is not stored as a scored submission.
    const now = await examRepository.responses(db, learner.userId, attempt.id);
    if (now.some((row) => row.itemId === item.id)) throw new PracticeError("conflict", "stale answer");
    await codeSubmissionRepository.record(db, learner.userId, {
      itemId: item.id,
      context: "exam",
      runner: "server",
      code: answer.code,
      results,
      durationMs: result.durationMs,
      errorKind: result.status === "ok" ? null : (result.error?.type ?? statusError(result.status)),
      missing: result.missing,
      itemVersion: curriculum.versionOf(item.id) ?? null,
    });
    await trackProductEvent("exercise_submitted", learner.userId, {
      itemId: item.id,
      kind: item.kind,
      passed: correct,
      testsPassed: results.filter((test) => test.passed).length,
      testsTotal: results.length,
      context: "exam",
    });
  }

  let row: ExamResponseRow | undefined;
  try {
    row = await examRepository.record(db, learner.userId, {
      attemptId: attempt.id,
      skill,
      itemId: item.id,
      choice,
      correct,
      itemVersion: curriculum.versionOf(item.id) ?? null,
    });
  } catch (error) {
    if (error instanceof ExamConflictError) throw new PracticeError("conflict", "stale answer");
    throw error;
  }
  // Read again: another item of this part may have been handed in meanwhile (two tabs), and the last one finishes.
  const after = stateOf(
    curriculum,
    attempt,
    row ? await examRepository.responses(db, learner.userId, attempt.id) : rows,
  );
  if (attempt.track === "ai" && row)
    await aiProjectEvents(learner, attempt, current, after.current, { correct, tests, db });
  // The AI exam's answers say so (the page follows its own pages); a Python exam's are as they always were.
  const extra = {
    ...(attempt.track === "ai" ? { track: "ai" as const } : {}),
    ...(capReached ? { capReached: true } : {}),
  };
  if (after.current) return { done: false, ...extra };
  const end = await finishAttempt(learner, attempt, after.form, after.answered, { ...options, db });
  return { done: true, ...(end === "assessing" ? { assessing: true } : {}), ...extra };
}

/**
 * The AI project's events (#21 contracts): `ai_project_started` when the answer just stored opens the project part,
 * `ai_project_submitted` when it was the project's hand-in, with the attempt's model calls and spend.
 */
async function aiProjectEvents(
  learner: Learner,
  attempt: ExamAttemptRow,
  before: { readonly project: boolean },
  after: { readonly project: boolean } | null,
  input: { correct: boolean; tests: { passed: number; total: number } | null; db: Db },
) {
  const { db } = input;
  if (!before.project && after?.project) {
    const past = await examRepository.finished(db, learner.userId, attempt.band, "ai");
    await trackProductEvent("ai_project_started", learner.userId, { attemptId: attempt.id, retake: past.length > 0 });
  }
  if (before.project && input.tests) {
    const calls = (await aiProjectCallRepository.ofAttempt(db, learner.userId, attempt.id)).filter(
      (call) => call.status === "settled",
    );
    const usd = calls.reduce((sum, call) => sum + (call.costUsd ?? 0), 0);
    await trackProductEvent("ai_project_submitted", learner.userId, {
      attemptId: attempt.id,
      passed: input.correct,
      testsPassed: input.tests.passed,
      testsTotal: input.tests.total,
      modelCalls: calls.length,
      costCents: Math.round(usdToEuros(usd) * 100),
    });
  }
}

/**
 * Whether an attempt is the AI exam's, still open and at its final project, not handed in yet: the only time its
 * program may call the real model (PyLab's endpoint asks before every call, #20).
 */
export async function aiProjectOpen(
  learner: Learner,
  attemptId: string,
  options: PracticeOptions & { phase?: "run" | "hand_in"; now?: Date } = {},
) {
  const db = options.db ?? getDb();
  const attempt = await examRepository.get(db, learner.userId, attemptId);
  if (attempt?.track !== "ai" || attempt.finishedAt) return false;
  const curriculum = await loadCurriculum({ ...options, db });
  const state = stateOf(curriculum, attempt, await examRepository.responses(db, learner.userId, attempt.id));
  if (state.current?.project !== true || state.answered.has(state.form.project ?? "")) return false;
  // Runs stop with the project's time; the hand-in (sent when time runs out too) keeps its own token until recorded.
  if (options.phase !== "hand_in" && (options.now ?? new Date()) > state.current.endsAt) return false;
  return true;
}

/** What a Run of the AI project shows (E2): the program's output on the example, and what its calls met. */
export type AiProjectRun = {
  readonly status: RunResult["status"];
  readonly stdout: string;
  readonly outputTruncated: boolean;
  readonly error: RunResult["error"];
  /** The cap (or the Runs' share of it) refused a call: the page says the cap is reached. */
  readonly capReached: boolean;
  /** The provider did not answer a call: nothing was charged, the page offers to try again. */
  readonly unavailable: boolean;
  /** The attempt's spend after this Run, and the cap, in euros. */
  readonly spentEur: number;
  readonly capEur: number;
};

/**
 * "Run" on the AI exam's project (#20): the program runs in the server sandbox on the example's input, calling the
 * real model through PyLab's endpoint with a token of this run. Its calls count against the Runs' share of the cap.
 * Nothing is graded and nothing is stored but the calls; the exam's own run cap applies.
 */
export async function runAiProject(
  learner: Learner,
  input: { attemptId: string; code: string },
  options: CheckOptions & ExamOptions = {},
): Promise<AiProjectRun> {
  const db = options.db ?? getDb();
  if (typeof input.code !== "string" || input.code.length > 100_000) {
    throw new PracticeError("bad_request", "code too long");
  }
  if (!(await aiProjectOpen(learner, input.attemptId, { ...options, db, phase: "run" }))) {
    throw new PracticeError("conflict", "the project is not open");
  }
  const attempt = await examRepository.get(db, learner.userId, input.attemptId);
  const curriculum = await loadCurriculum({ ...options, db });
  const form = attempt ? formOrThrow(curriculum, attempt.band, attempt.version, "ai") : undefined;
  const item = form?.project ? itemOrThrow(curriculum, form.project) : undefined;
  if (!item || item.kind === "multiple_choice" || item.kind === "predict_output") {
    throw new PracticeError("not_found", "no project");
  }
  const quota = await consumeDailyQuota(learner, "exam_run", { ...options, db });
  if (!quota.allowed) throw new DailyLimitError("exam_run", quota.limit);
  const run = newAiProjectRun({ attemptId: input.attemptId, userId: learner.userId, phase: "run" }, options.now);
  const example = item.tests.find((test) => !test.hidden);
  const result = await (options.runner ?? serverRunner()).run(
    { code: input.code, ...(example?.stdin ? { stdin: example.stdin } : {}) },
    { aiGateway: aiGatewayFor(run.token) },
  );
  const calls = await aiProjectCallRepository.run(db, learner.userId, run.runId);
  return {
    status: result.status,
    stdout: result.stdout,
    outputTruncated: result.outputTruncated,
    error: result.error,
    capReached: calls.refused > 0,
    unavailable: calls.failed > 0,
    spentEur: usdToEuros(await aiProjectCallRepository.spent(db, learner.userId, input.attemptId)),
    capEur: await aiProjectCapEur(db),
  };
}

/** E3 (and E4, #31): the last finished attempt, as the result page shows it. */
export type ExamOutcome = {
  readonly attemptId: string;
  /** The Python ladder's exam, or the AI track's (#20): passing that one completes the track, never a band. */
  readonly track: Track;
  readonly band: Band;
  readonly target: Band;
  readonly promoted: boolean;
  /** The top band's exam: passing it completes the scale instead of promoting to a next band (E3 "P5 completed"). */
  readonly completesScale: boolean;
  readonly finishedAt: Date;
  /** The three parts: part 1 as a share right, parts 2 and 3 as exercises passed of those asked. */
  readonly parts: readonly {
    readonly part: 1 | 2 | 3;
    readonly passed: boolean;
    readonly carried: boolean;
    readonly score: number;
    readonly of: number;
    /** What the part needs: part 1 a share right, parts 2 and 3 exercises (or bugs) passed. */
    readonly needed: number;
  }[];
  readonly skills: Readonly<Record<Skill, SkillVerdict>>;
  /**
   * P4–P5, when writing code was asked: the final project's tests, the rubric (null when it was never asked: the
   * exercises or the tests already decided), and what the run that decided it says to improve and does well. The
   * assessor's notes are about the learner's code, never an item's text.
   */
  readonly project: ProjectOutcome | null;
  /** The path that follows, and whether its lessons are written yet. */
  readonly nextPath: LearningPath | null;
  readonly nextPathReady: boolean;
  /** E4, an attempt not passed: how long the parts passed hold, and the path updated on what it missed. */
  readonly partialValidDays: number;
  readonly training: Training | null;
};

/** One criterion of the rubric as the learner reads it: the line (and function) it is about, and the note. */
export type RubricNote = Pick<RubricEntry, "criterion" | "line" | "function" | "note">;

export type ProjectOutcome = {
  readonly testsPassed: boolean;
  /** The project's tests, hidden ones included, passed of all (null when it was never handed in). */
  readonly tests: { readonly passed: number; readonly total: number } | null;
  readonly rubric: "met" | "not_met" | null;
  /** The criteria met in the run that decided, of all, and how many the rubric needs (null without a rubric). */
  readonly criteria: { readonly met: number; readonly total: number; readonly required: number } | null;
  readonly improve: readonly RubricNote[];
  readonly good: readonly RubricNote[];
};

const noteOf = (entry: RubricEntry): RubricNote => ({
  criterion: entry.criterion,
  line: entry.line,
  function: entry.function,
  note: entry.note,
});

/** A part of items (1–3), as opposed to the final project. */
type ItemPart = Extract<(typeof EXAM_PARTS)[number], { project: false }>;

/** The tests of a handed-in project: passed of all. */
const testsOf = (row: { testsPassed: number; results: readonly unknown[] } | null) =>
  row ? { passed: row.testsPassed, total: row.results.length } : null;

async function projectOutcome(
  learner: Learner,
  attempt: ExamAttemptRow,
  form: ExamForm,
  answered: ReadonlyMap<string, ExamResponseRow>,
  db: Db,
): Promise<ProjectOutcome | null> {
  if (attempt.carried.includes("write_code") || !rulesOf(attempt).finalProject) {
    return null;
  }
  const projectId = projectIdOf(attempt, form);
  const testsPassed = answered.get(projectId)?.correct === true;
  const feedback = rubricFeedback(rubricRunsOf(await examRepository.rubricRuns(db, learner.userId, attempt.id)));
  return {
    testsPassed,
    tests: testsOf(await projectSubmission(db, learner, attempt, projectId)),
    rubric: feedback?.verdict ?? null,
    criteria: feedback
      ? {
          met: feedback.good.length,
          total: feedback.good.length + feedback.improve.length,
          required: rubricOf(attempt).required,
        }
      : null,
    improve: feedback?.improve.map(noteOf) ?? [],
    good: feedback?.good.map(noteOf) ?? [],
  };
}

export async function getExamOutcome(learner: Learner, options: ExamOptions = {}): Promise<ExamOutcome | null> {
  const db = options.db ?? getDb();
  // An attempt whose finish was lost is finished first.
  await openAttempt(learner, { ...options, db });
  const last = await lastFinishedAttempt(learner, { ...options, db });
  if (!last) return null;
  const curriculum = await loadCurriculum({ ...options, db });
  const rows = await examRepository.responses(db, learner.userId, last.id);
  const form = formOrThrow(curriculum, last.band, last.version, last.track);
  const answered = new Map(rows.map((row) => [row.itemId, row]));
  const verdict = gradeOf(last, form, answered, await storedRubric(learner, last, db));
  if (verdict.status !== "decided") throw new Error(`exam attempt ${last.id} is finished but its grade is not`);
  const carried = new Set<Skill>(last.carried);
  const rules = rulesOf(last);
  // The final project is shown inside writing code (`project`), not as a part of its own.
  const parts = EXAM_PARTS.filter((part): part is ItemPart => !part.project).map((part) => {
    const skills: readonly Skill[] = part.skills;
    const ids = skills.filter((skill) => !carried.has(skill)).flatMap((skill) => form.items[skill]);
    const right = ids.filter((id) => answered.get(id)?.correct === true).length;
    return {
      part: part.part,
      passed: skills.every((skill) => verdict.skills[skill].passed),
      carried: skills.every((skill) => carried.has(skill)),
      score: part.part === 1 ? (ids.length === 0 ? 1 : right / ids.length) : right,
      of: part.part === 1 ? 1 : ids.length,
      needed: neededFor(part.part, rules),
    };
  });
  const ai = last.track === "ai";
  const target = ai ? last.band : examTarget(last.band);
  // The top band's exam completes the scale, the AI exam its track: no path follows either.
  const nextPath = !ai && nextBand(last.band) ? pathForBand(target) : null;
  return {
    attemptId: last.id,
    track: last.track,
    band: last.band,
    target,
    promoted: last.promoted === true,
    completesScale: !ai && nextBand(last.band) === null,
    finishedAt: last.finishedAt ?? last.startedAt,
    parts,
    skills: verdict.skills,
    project: await projectOutcome(learner, last, form, answered, db),
    nextPath,
    nextPathReady: nextPath ? pathHasContent(curriculum, nextPath) : false,
    partialValidDays: rules.partialValidDays,
    training: last.promoted
      ? null
      : ai
        ? await aiTraining(learner, last, { ...options, db })
        : await trainingFor(learner, last.id, { ...options, db }),
  };
}

/**
 * E4 of the AI exam (#20): what to train (the objectives missed) and when a new attempt opens. The AI track has no
 * session plan of its own: its lessons stay open on Percorso, and practice on the objectives missed counts.
 */
async function aiTraining(learner: Learner, attempt: ExamAttemptRow, options: ExamOptions & { db: Db }) {
  const curriculum = await loadCurriculum(options);
  const { past, retake, missed } = await historyOf(learner, attempt.band, options.now ?? new Date(), {
    ...options,
    track: "ai",
  });
  if (past.at(-1)?.id !== attempt.id) return null;
  return {
    band: attempt.band,
    attemptId: attempt.id,
    missed: missed.flatMap((id) => {
      const objective = curriculum.getObjective(id);
      return objective ? [{ id, focus: objective.focus }] : [];
    }),
    sessions: [],
    next: null,
    retry: retake.open ? null : { opensOn: retake.opensOn, sessionsMissing: retake.sessionsMissing },
  } satisfies Training;
}

/** The training after this attempt, when it is the last one on the learner's current path. */
async function trainingFor(learner: Learner, attemptId: string, options: ExamOptions) {
  const training = await getTraining(learner, options);
  return training?.attemptId === attemptId ? training : null;
}

/** The path updated after an exam not passed (US-15): what to train, the sessions added, and when to retry. */
export type Training = {
  readonly band: Band;
  readonly attemptId: string;
  /** The objectives missed, with their short label (E4's "What to train"). */
  readonly missed: readonly { readonly id: string; readonly focus: Localized }[];
  readonly sessions: readonly TrainingSession[];
  /** The first session not done yet; null once all are done. */
  readonly next: TrainingSession | null;
  /** When a new attempt opens (the days part) and the sessions still missing; null when it is open. */
  readonly retry: { readonly opensOn: Date; readonly sessionsMissing: number } | null;
};

/**
 * The training on the learner's path after their last attempt at its band's exam was not passed: null when there is
 * none (no attempt, a promotion, another path). The plan is @pylab/progress-policy's, from the objectives missed and
 * the practice days on them since; the retry gate is @pylab/exam's.
 */
export async function getTraining(learner: Learner, options: ExamOptions = {}): Promise<Training | null> {
  // The path's training is the Python ladder's; the AI exam's lives in its outcome (`aiTraining`).
  if (trackOf(options) !== "python") return null;
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const curriculum = await loadCurriculum({ ...options, db });
  const profile = await profileRepository.get(db, learner.userId);
  const path = profile?.currentPath;
  if (!path) return null;
  const band = pathBands(path).from;
  if (!examExists(curriculum, band)) return null;
  const { past, retake, rules, missed, sessionsSince } = await historyOf(learner, band, now, { ...options, db });
  const last = past.at(-1);
  if (!last || last.promoted || !last.finishedAt) return null;
  const sessions = trainingPlan(curriculum, path, missed, rules.retakeAfterSessions, sessionsSince);
  return {
    band,
    attemptId: last.id,
    missed: missed.flatMap((id) => {
      const objective = curriculum.getObjective(id);
      return objective ? [{ id, focus: objective.focus }] : [];
    }),
    sessions,
    next: sessions.find((session) => !session.done) ?? null,
    retry: retake.open ? null : { opensOn: retake.opensOn, sessionsMissing: retake.sessionsMissing },
  };
}

/**
 * The learner's attempt waiting for its rubric (#164): open, every answer in, its grade not decided. Null for any
 * other attempt, another learner's included.
 */
async function assessedAttempt(curriculum: Curriculum, learner: Learner, attemptId: string, db: Db) {
  const attempt = await examRepository.get(db, learner.userId, attemptId);
  if (!attempt || attempt.finishedAt) return null;
  const state = stateOf(curriculum, attempt, await examRepository.responses(db, learner.userId, attempt.id));
  if (state.current) return null;
  const verdict = gradeOf(attempt, state.form, state.answered, await storedRubric(learner, attempt, db));
  if (verdict.status === "decided") return null;
  return { attempt, state };
}

/** What the final project's rubric needs next, for the agent's `review_final_project` (one step of its workflow). */
export type RubricAsk =
  /** Nothing to ask: the attempt is not waiting for its rubric (decided, not the learner's, not over). */
  | { readonly kind: "none" }
  /** A run was refused twice, or the handed-in project is missing: logged, nothing more is asked. */
  | { readonly kind: "stuck" }
  /** Another grading is asking the assessor for this attempt right now (it holds the lease, #166). */
  | { readonly kind: "busy" }
  /**
   * Ask the assessor this run, this try, with this message, for an answer in this JSON Schema. The ask holds the
   * attempt's lease until `lease` (an ISO time): hand it back to `submitRubricDraft`, which releases it.
   */
  | {
      readonly kind: "ask";
      readonly run: number;
      readonly try: number;
      readonly message: string;
      readonly outputSchema: JsonSchemaObject;
      readonly lease: string;
    };

/** The most assessor calls one attempt can take (three runs, each tried twice): a bound for the agent's loop. */
export const RUBRIC_MAX_CALLS = rubricMaxCalls(RUBRIC_V1);

export async function nextRubricAsk(
  learner: Learner,
  input: { attemptId: string; lang: "en" | "it" },
  options: ExamOptions = {},
): Promise<RubricAsk> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const log = options.log ?? console;
  const assessed = await assessedAttempt(curriculum, learner, input.attemptId, db);
  if (!assessed) return { kind: "none" };
  const { attempt, state } = assessed;
  if (leaseHeld(attempt, options)) return { kind: "busy" };
  const plan = rubricPlan(await examRepository.rubricRuns(db, learner.userId, attempt.id), rubricOf(attempt));
  if (plan.kind === "decided") {
    // Stored meanwhile by another grading: finish the attempt now.
    await finishAttempt(learner, attempt, state.form, state.answered, { ...options, db });
    return { kind: "none" };
  }
  if (plan.kind === "stuck") {
    log.error(`[exam] rubric run ${plan.run} of attempt ${attempt.id} refused twice: the attempt stays assessed`);
    return { kind: "stuck" };
  }
  const request = await rubricMessageOf(curriculum, db, learner, attempt, state.form, input.lang);
  if (!request) {
    log.error(`[exam] attempt ${attempt.id} has no handed-in project to assess`);
    return { kind: "stuck" };
  }
  // The agent's call holds the lease like a grading in the services: one caller at a time, six calls at most.
  const now = clockOf(options)();
  const held = await examRepository.claimAssessment(
    db,
    learner.userId,
    attempt.id,
    new Date(now.getTime() + ASSESSMENT_LEASE_MS),
    now,
  );
  if (!held) return { kind: "busy" };
  return {
    kind: "ask",
    run: plan.run,
    try: plan.try,
    message: request.message,
    outputSchema: rubricDraftJsonSchemaOf(rubricOf(attempt)),
    lease: held.toISOString(),
  };
}

/**
 * The assessor's draft for the run `nextRubricAsk` asked: checked in code and stored, held or refused. `answered:
 * false` stores a try the assessor did not answer (a failed turn), which counts like a refused draft. When the runs
 * stored then decide, the attempt is graded and finished (`finished`). A draft for a run that is no longer the one
 * asked (another grading got there first) is not stored: `stale`.
 */
export async function submitRubricDraft(
  learner: Learner,
  input: {
    attemptId: string;
    run: number;
    try: number;
    draft: unknown;
    lang: "en" | "it";
    answered?: boolean;
    /** The lease `nextRubricAsk` took: released here, whatever the draft. */
    lease?: string;
  },
  options: ExamOptions = {},
): Promise<RubricTryOutcome & { readonly finished: boolean }> {
  const db = options.db ?? getDb();
  try {
    return await storeDraft(learner, input, { ...options, db });
  } finally {
    if (input.lease) {
      await examRepository.releaseAssessment(db, learner.userId, input.attemptId, new Date(input.lease));
    }
  }
}

/** Hands back the lease of an ask whose draft never came (the agent's turn was cancelled). */
export async function releaseRubricAsk(
  learner: Learner,
  input: { attemptId: string; lease: string },
  options: ExamOptions = {},
) {
  const db = options.db ?? getDb();
  await examRepository.releaseAssessment(db, learner.userId, input.attemptId, new Date(input.lease));
}

async function storeDraft(
  learner: Learner,
  input: { attemptId: string; run: number; try: number; draft: unknown; lang: "en" | "it"; answered?: boolean },
  options: ExamOptions & { db: Db },
): Promise<RubricTryOutcome & { readonly finished: boolean }> {
  const { db } = options;
  const curriculum = await loadCurriculum({ ...options, db });
  const log = options.log ?? console;
  const assessed = await assessedAttempt(curriculum, learner, input.attemptId, db);
  if (!assessed) return { kind: "stale", finished: false };
  const { attempt, state } = assessed;
  const plan = rubricPlan(await examRepository.rubricRuns(db, learner.userId, attempt.id), rubricOf(attempt));
  if (plan.kind !== "ask" || plan.run !== input.run || plan.try !== input.try)
    return { kind: "stale", finished: false };
  const request = await rubricMessageOf(curriculum, db, learner, attempt, state.form, input.lang);
  if (!request) return { kind: "stale", finished: false };
  const outcome = await storeRubricTry(
    db,
    learner,
    attempt,
    plan,
    input.answered === false ? NO_ANSWER : input.draft,
    request,
  );
  if (outcome.kind === "refused") {
    log.warn(`[exam] rubric run ${plan.run} try ${plan.try} refused: ${outcome.problems.join(", ")}`);
  }
  const end = await finishAttempt(learner, attempt, state.form, state.answered, {
    ...options,
    db,
    assessor: undefined,
  });
  return { ...outcome, finished: end === "finished" };
}

/** Whether a grading holds the attempt's assessment now. */
const leaseHeld = (attempt: ExamAttemptRow, options: ExamOptions) =>
  attempt.assessingUntil !== null && attempt.assessingUntil.getTime() > clockOf(options)().getTime();

/** After a try the assessor did not answer (or two refused drafts in a row), the page asks again after this long. */
export const ASSESSMENT_RETRY_MS = 30_000;

/**
 * E2 after the final project's hand-in (#166, boards E2 "Assessment in progress" and "The review is not answering"):
 * where the rubric of the learner's attempt stands. Never a verdict: that is read on the result page once it decides.
 */
export type ExamAssessment = {
  readonly attemptId: string;
  readonly band: Band;
  /** When the project was handed in. */
  readonly handedInAt: Date;
  /** The project's tests, hidden ones included: they passed, or the rubric would not be asked. */
  readonly tests: { readonly passed: number; readonly total: number } | null;
  /**
   * - running: a grading is asking the assessor now;
   * - idle: nobody is (the grading started at the hand-in did not run, or stopped): the page starts one;
   * - unanswered: the last try failed (no answer, or a refused draft) and nobody is asking: the page says so and asks
   *   again at `retryAt`, or at once on "Try again now";
   * - stuck: a run failed twice: nothing more is asked until an admin resumes it (I1).
   */
  readonly state: "running" | "idle" | "unanswered" | "stuck";
  readonly retryAt: Date | null;
};

async function assessmentOf(
  learner: Learner,
  attempt: ExamAttemptRow,
  form: ExamForm,
  options: ExamOptions & { db: Db },
): Promise<ExamAssessment | null> {
  const { db } = options;
  const rules = rulesOf(attempt);
  if (!rules.rubric || !form.project) return null;
  const rows = await examRepository.rubricRuns(db, learner.userId, attempt.id);
  const plan = rubricPlan(rows, rules.rubric);
  const response = (await examRepository.responses(db, learner.userId, attempt.id)).find(
    (row) => row.itemId === form.project,
  );
  const submission = await projectSubmission(db, learner, attempt, form.project);
  const last = rows.at(-1);
  const failed = plan.kind === "ask" && plan.try > 1;
  const state: ExamAssessment["state"] =
    plan.kind === "stuck" || !submission?.passed
      ? "stuck"
      : leaseHeld(attempt, options)
        ? "running"
        : failed
          ? "unanswered"
          : "idle";
  return {
    attemptId: attempt.id,
    band: attempt.band,
    handedInAt: response?.createdAt ?? attempt.updatedAt,
    tests: testsOf(submission),
    state,
    retryAt: state === "unanswered" && last ? new Date(last.createdAt.getTime() + ASSESSMENT_RETRY_MS) : null,
  };
}

/** The learner's assessment under way, or null when no attempt is waiting for its rubric. */
export async function getExamAssessment(learner: Learner, options: ExamOptions = {}): Promise<ExamAssessment | null> {
  const view = await getExamView(learner, options);
  return view.kind === "assessing" ? view.assessment : null;
}

/**
 * Grades an attempt waiting for its rubric with this assessor: the runs it still needs, then the result. `finished`
 * once it is decided; `assessing` while it still waits (the assessor did not answer, a run was refused twice, or
 * another grading holds the attempt and is asking). Without `attemptId`, the learner's open attempt.
 */
export async function assessFinalProject(
  learner: Learner,
  input: { attemptId?: string },
  options: ExamOptions & { assessor: RubricAssessor },
): Promise<"finished" | "assessing" | "none"> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const attemptId = input.attemptId ?? (await examRepository.open(db, learner.userId, trackOf(options)))?.id;
  if (!attemptId) return "none";
  const assessed = await assessedAttempt(curriculum, learner, attemptId, db);
  if (!assessed) return "none";
  return finishAttempt(learner, assessed.attempt, assessed.state.form, assessed.state.answered, { ...options, db });
}

/**
 * I1, "Resume the exam's assessment" (#166): the way out for a learner's attempt whose rubric is stuck (a run refused,
 * or not answered, twice). The refused tries of that run are removed, so it is asked again with two fresh tries, and
 * the action is recorded for the admins. An attempt that is only waiting (nobody asking) is resumed as it is; one a
 * grading is asking for right now is left alone. The caller then grades it (`assessFinalProject`), never here.
 */
export async function reassessExam(
  actor: AdminActor,
  target: Learner,
  options: ExamOptions = {},
): Promise<{ readonly outcome: "none" | "running" | "resumed"; readonly attemptId?: string }> {
  assertCan(actor, { exam: ["reassess"] });
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  // The attempt waiting for its rubric, on either track (a learner may sit the AI exam beside the Python ladder's).
  let assessed: Awaited<ReturnType<typeof assessedAttempt>> = null;
  for (const track of ["python", "ai"] as const) {
    const open = await examRepository.open(db, target.userId, track);
    assessed = open ? await assessedAttempt(curriculum, target, open.id, db) : null;
    if (assessed) break;
  }
  if (!assessed) return { outcome: "none" };
  const { attempt } = assessed;
  if (leaseHeld(attempt, options)) return { outcome: "running", attemptId: attempt.id };
  const plan = rubricPlan(await examRepository.rubricRuns(db, target.userId, attempt.id), rubricOf(attempt));
  const removed =
    plan.kind === "stuck" ? await examRepository.resetRubricRun(db, target.userId, attempt.id, plan.run) : [];
  await adminAuditRepository.record(db, {
    action: "exam-reassess",
    actorUserId: actor.userId,
    targetUserId: target.userId,
    detail: {
      attempt: attempt.id,
      run: plan.kind === "stuck" ? plan.run : null,
      removed: removed.length,
      problems: [...new Set(removed.flatMap((row) => row.problems ?? []))].join(",") || null,
    },
  });
  (options.log ?? console).warn(
    `[exam] attempt ${attempt.id} resumed by an admin${plan.kind === "stuck" ? ` (run ${plan.run}, ${removed.length} refused tries removed)` : ""}`,
  );
  return { outcome: "resumed", attemptId: attempt.id };
}
