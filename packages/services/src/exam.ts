import { type Band, bandSchema, type LearningPath, pathBands, type Skill } from "@pylab/contracts";
import {
  EXAM_PARTS,
  type ExamForm,
  examForm,
  getExamItem,
  getItem,
  getObjective,
  hasExam,
  ITEMS,
  type Item,
  type Localized,
} from "@pylab/curriculum";
import {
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
  retakeStatus,
  type SkillVerdict,
} from "@pylab/exam";
import { pathForBand, pathHasContent } from "@pylab/paths";
import {
  type ExamReadiness,
  examReadiness,
  examReady,
  missedObjectives,
  type TrainingSession,
  trainingPlan,
} from "@pylab/progress-policy";
import type { RunResult } from "@pylab/sandbox";
import { trackProductEvent } from "./analytics.ts";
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
import { serverRunner } from "./sandbox.ts";
import { consumeDailyQuota, DailyLimitError } from "./usage-limits.ts";

/**
 * The level-up exam (US-13, US-14, boards E1–E3): a fixed form of the band's exam, picked when the attempt starts and
 * kept, so a reload resumes the same version. Three parts in order (reading code and concepts, writing code,
 * debugging), the skills carried from an earlier attempt left out. Closed answers are checked against the key here;
 * code runs in the server sandbox against every test, hidden ones included, which never reach the browser. No tutor,
 * no hints, no right or wrong until the end. The last answer grades the attempt once, under the rules fixed at its
 * start (@pylab/exam); a promotion writes the earned band on the profile.
 */

type ExamOptions = PracticeOptions & { locale?: string };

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

/** The exam's parts as E1 lists them: what each asks and what it needs. */
export type ExamPartInfo = {
  readonly part: 1 | 2 | 3;
  readonly skills: readonly Skill[];
  readonly items: number;
  readonly minutes: number;
  /** Part 1: the share right needed; parts 2 and 3: exercises (or bugs) that must pass. */
  readonly needed: number;
};

export type ExamIntro = {
  readonly band: Band;
  readonly target: Band;
  /** The parts asked (a part whose skills are all carried is left out). */
  readonly parts: readonly ExamPartInfo[];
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
  | { readonly kind: "ready"; readonly band: Band; readonly intro: ExamIntro; readonly retake: boolean };

/** The items an attempt asks, part by part, carried skills left out. */
type AskedPart = {
  readonly part: 1 | 2 | 3;
  readonly skills: readonly Skill[];
  readonly minutes: number;
  readonly items: readonly string[];
};

function askedParts(form: ExamForm, carried: readonly Skill[]): AskedPart[] {
  const held = new Set(carried);
  return EXAM_PARTS.flatMap((part) => {
    const skills = part.skills.filter((skill) => !held.has(skill));
    if (skills.length === 0) return [];
    return [{ part: part.part, skills, minutes: part.minutes, items: skills.flatMap((skill) => form.items[skill]) }];
  });
}

function introOf(band: Band, target: Band, form: ExamForm, carried: readonly Skill[], rules: ExamRules): ExamIntro {
  const parts = askedParts(form, carried).map(
    (part): ExamPartInfo => ({
      part: part.part,
      skills: part.skills,
      items: part.items.length,
      minutes: part.minutes,
      needed:
        part.part === 1 ? rules.closedThreshold : part.part === 2 ? rules.writeCode.required : rules.debug.required,
    }),
  );
  return {
    band,
    target,
    parts,
    carried,
    minutes: parts.reduce((sum, part) => sum + part.minutes, 0),
    retakeAfterDays: rules.retakeAfterDays,
    partialValidDays: rules.partialValidDays,
  };
}

function itemOrThrow(id: string): Item {
  const item = getExamItem(id);
  if (!item) throw new Error(`exam item ${id} is missing`);
  return item;
}

function formOrThrow(band: Band, version: number): ExamForm {
  const form = examForm(band, version);
  if (!form) throw new Error(`exam ${band} has no version ${version}`);
  return form;
}

const skillOf = (form: ExamForm, itemId: string): Skill => {
  const skill = EXAM_SKILLS.find((candidate) => form.items[candidate].includes(itemId));
  if (!skill) throw new Error(`exam item ${itemId} is not in this form`);
  return skill;
};

/** Where an attempt is: the part under way, its items, and when its time runs out. */
function stateOf(attempt: ExamAttemptRow, rows: readonly ExamResponseRow[]) {
  const form = formOrThrow(attempt.band, attempt.version);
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

/** The attempt graded from its answers, under the rules version it started with. */
function gradeOf(attempt: ExamAttemptRow, form: ExamForm, answered: ReadonlyMap<string, ExamResponseRow>) {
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
  const verdict = gradeExam(attempt.band, answers, { carried: attempt.carried, rulesVersion: attempt.rulesVersion });
  // A final project (P4, P5) needs the assessor's rubric; no such exam is written yet.
  if (verdict.status !== "decided") throw new Error(`exam ${attempt.band} needs a rubric, not supported yet`);
  return verdict;
}

/** The end of an attempt: graded and marked finished, once; a promotion is then written on the profile. */
async function finishAttempt(
  learner: Learner,
  attempt: ExamAttemptRow,
  form: ExamForm,
  answered: ReadonlyMap<string, ExamResponseRow>,
  options: ExamOptions,
) {
  const db = options.db ?? getDb();
  const verdict = gradeOf(attempt, form, answered);
  const finished = await examRepository.finish(db, learner.userId, attempt.id, {
    promoted: verdict.promoted,
    passedNow: verdict.passedNow,
    verdict: { rulesVersion: verdict.rulesVersion, skills: verdict.skills },
  });
  if (finished) await applyPromotion(learner, finished, options, true);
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
  const target = examTarget(attempt.band);
  const completes = target === attempt.band;
  const db = options.db ?? getDb();
  const profile = await profileRepository.get(db, learner.userId);
  if (bandRank(profile?.earnedBand) >= bandRank(target) && !(completes && fresh)) return;
  const path = completes ? null : pathForBand(target);
  if (bandRank(profile?.earnedBand) < bandRank(target)) {
    await profileRepository.upsert(db, learner.userId, {
      earnedBand: target,
      overallBand: bandRank(profile?.overallBand) >= bandRank(target) ? (profile?.overallBand ?? target) : target,
      ...(path && pathHasContent(path) ? { currentPath: path } : {}),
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
  const last = await examRepository.lastFinished(db, learner.userId);
  if (last) await applyPromotion(learner, last, { ...options, db });
  return last;
}

/** The open attempt and its state; one whose last answer was stored but whose finish was lost is finished here. */
async function openAttempt(learner: Learner, options: ExamOptions) {
  const db = options.db ?? getDb();
  const open = await examRepository.open(db, learner.userId);
  if (!open) return null;
  const rows = await examRepository.responses(db, learner.userId, open.id);
  const state = stateOf(open, rows);
  if (!state.current) {
    await finishAttempt(learner, open, state.form, state.answered, { ...options, db });
    return null;
  }
  return { attempt: open, rows, state };
}

const PRACTICE_ITEM_IDS = new Set(ITEMS.map((item) => item.id));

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
  const outcomes = await practiceHistoryRepository.outcomesSince(db, learner.userId, since);
  return new Set(
    outcomes
      .filter((outcome) => PRACTICE_ITEM_IDS.has(outcome.itemId))
      .filter((outcome) => !objectives || objectives.has(getItem(outcome.itemId)?.objective ?? ""))
      .map((outcome) => outcome.at.toISOString().slice(0, 10)),
  ).size;
}

/** The objectives a finished attempt missed: those of its wrong answers in the skills it did not pass. */
async function missedBy(learner: Learner, attempt: ExamAttemptRow, options: ExamOptions): Promise<string[]> {
  if (attempt.promoted) return [];
  const db = options.db ?? getDb();
  const rows = await examRepository.responses(db, learner.userId, attempt.id);
  const form = formOrThrow(attempt.band, attempt.version);
  const verdict = gradeOf(attempt, form, new Map(rows.map((row) => [row.itemId, row])));
  const failed = EXAM_SKILLS.filter((skill) => !verdict.skills[skill].passed);
  const asked = new Set(rows.map((row) => row.itemId));
  // In the order the exam asks them, so the objectives to train follow the exam's own order.
  const answers = EXAM_SKILLS.flatMap((skill) => form.items[skill])
    .filter((id) => asked.has(id))
    .map((id) => {
      const row = rows.find((entry) => entry.itemId === id);
      return { objective: itemOrThrow(id).objective, skill: skillOf(form, id), correct: row?.correct === true };
    });
  const missed = missedObjectives(answers, failed);
  // Every item is answered before an attempt finishes; should one not be, the failed skills' objectives stand in, so
  // the sessions (and the retry they open) never wait on an empty list.
  if (missed.length > 0 || failed.length === 0) return missed;
  return [...new Set(failed.flatMap((skill) => form.items[skill]).map((id) => itemOrThrow(id).objective))];
}

/** What the past attempts at a band leave to the next one: the versions seen, the carried skills, the retake gate. */
async function historyOf(learner: Learner, band: Band, now: Date, options: ExamOptions) {
  const db = options.db ?? getDb();
  const rules = examRules(band);
  const past = await examRepository.finished(db, learner.userId, band);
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

/** E1: where the learner stands with the exam of their path's band. */
export async function getExamStatus(learner: Learner, options: ExamOptions = {}): Promise<ExamStatus> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const open = await openAttempt(learner, { ...options, db });
  await lastFinishedAttempt(learner, { ...options, db });
  const profile = await profileRepository.get(db, learner.userId);
  if (open) {
    const { attempt } = open;
    const target = examTarget(attempt.band);
    const intro = introOf(
      attempt.band,
      target,
      open.state.form,
      attempt.carried,
      examRules(attempt.band, attempt.rulesVersion),
    );
    return { kind: "in_progress", band: attempt.band, intro, attemptId: attempt.id };
  }
  const path: LearningPath | null = profile?.currentPath ?? null;
  if (!path) return { kind: "no_path" };
  const band = pathBands(path).from;
  const target = examTarget(band);
  const completes = target === band;
  // The top band's exam completes the scale: it is passed once an attempt at it was, whatever band was earned before.
  if (completes && (await scaleCompleted(db, learner.userId))) {
    return { kind: "passed", band, earned: band, completed: true };
  }
  if (!hasExam(band)) {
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
  const intro = introOf(band, target, formOrThrow(band, 1), carried, rules);
  const lessons = await lessonProgressRepository.list(db, learner.userId);
  const records = lessons.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt }));
  if (!examReady(path, records)) return { kind: "not_ready", band, intro };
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
  const [lessons, evidence] = await Promise.all([
    lessonProgressRepository.list(options.db, learner.userId),
    getExamEvidence(learner, options),
  ]);
  const verified = new Set(evidence.flatMap((record) => (record.state === "evidenced" ? [record.objective.id] : [])));
  return examReadiness(
    path,
    lessons.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt })),
    verified,
  );
}

export async function getExamCard(learner: Learner, options: ExamOptions = {}): Promise<ExamCard> {
  const db = options.db ?? getDb();
  const status = await getExamStatus(learner, { ...options, db });
  if (status.kind === "no_path") return { kind: "none" };
  if (status.kind === "passed") {
    return { kind: "passed", band: status.band, earned: status.earned, completed: status.completed };
  }
  if (status.kind === "in_progress") return { kind: "in_progress", band: status.band };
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
  if (status.kind === "in_progress") return { attemptId: status.attemptId };
  if (status.kind !== "ready") throw new PracticeError("not_reachable", `the exam is not open (${status.kind})`);
  const { past, carried, rules } = await historyOf(learner, status.band, now, { ...options, db });
  const version = pickVersion(
    status.band,
    past.map((row) => row.version),
    options.seed ?? Math.floor(Math.random() * 1_000_000),
    rules,
  );
  const { attempt, created } = await examRepository.start(db, learner.userId, {
    band: status.band,
    version,
    rulesVersion: rules.version,
    carried,
  });
  if (created) {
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
  | {
      readonly kind: "item";
      readonly attemptId: string;
      readonly band: Band;
      readonly target: Band;
      readonly item: ClientItem;
      readonly skill: Skill;
      /** The part under way (1–3 as on E1), its place among the parts asked, and when its suggested time ends. */
      readonly part: 1 | 2 | 3;
      readonly partIndex: number;
      readonly parts: number;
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
  const open = await openAttempt(learner, options);
  if (!open) return { kind: "none" };
  const { attempt, state } = open;
  const current = state.current;
  if (!current) return { kind: "none" };
  const pending = current.items.filter((id) => !state.answered.has(id));
  const closed = current.part === 1;
  const itemId =
    !closed && options.itemId && pending.includes(options.itemId) ? options.itemId : (pending[0] as string);
  return {
    kind: "item",
    attemptId: attempt.id,
    band: attempt.band,
    target: examTarget(attempt.band),
    item: clientItem(itemOrThrow(itemId)),
    skill: skillOf(state.form, itemId),
    part: current.part,
    partIndex: current.index + 1,
    parts: state.parts.length,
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
  options: CheckOptions & { locale?: string } = {},
): Promise<{ done: boolean }> {
  const db = options.db ?? getDb();
  const attempt = await examRepository.get(db, learner.userId, answer.attemptId);
  if (!attempt || attempt.finishedAt) throw new PracticeError("not_found", "no open exam attempt");
  const rows = await examRepository.responses(db, learner.userId, attempt.id);
  const state = stateOf(attempt, rows);
  const current = state.current;
  if (!current?.items.includes(answer.itemId) || state.answered.has(answer.itemId)) {
    throw new PracticeError("conflict", "stale answer");
  }
  const item = itemOrThrow(answer.itemId);
  const skill = skillOf(state.form, item.id);

  let correct: boolean;
  let choice: number | null = null;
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
    const result: RunResult = await runner.run({
      code: answer.code,
      cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
    });
    const results = item.tests.map((test) => ({
      name: test.name,
      passed: result.tests.find((run) => run.name === test.name)?.passed === true,
    }));
    correct = result.allPassed && results.every((test) => test.passed);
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
    });
  } catch (error) {
    if (error instanceof ExamConflictError) throw new PracticeError("conflict", "stale answer");
    throw error;
  }
  // Read again: another item of this part may have been handed in meanwhile (two tabs), and the last one finishes.
  const after = stateOf(attempt, row ? await examRepository.responses(db, learner.userId, attempt.id) : rows);
  if (after.current) return { done: false };
  await finishAttempt(learner, attempt, after.form, after.answered, { ...options, db });
  return { done: true };
}

/** E3 (and E4, #31): the last finished attempt, as the result page shows it. */
export type ExamOutcome = {
  readonly attemptId: string;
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
  /** The path that follows, and whether its lessons are written yet. */
  readonly nextPath: LearningPath | null;
  readonly nextPathReady: boolean;
  /** E4, an attempt not passed: how long the parts passed hold, and the path updated on what it missed. */
  readonly partialValidDays: number;
  readonly training: Training | null;
};

export async function getExamOutcome(learner: Learner, options: ExamOptions = {}): Promise<ExamOutcome | null> {
  const db = options.db ?? getDb();
  // An attempt whose finish was lost is finished first.
  await openAttempt(learner, { ...options, db });
  const last = await lastFinishedAttempt(learner, { ...options, db });
  if (!last) return null;
  const rows = await examRepository.responses(db, learner.userId, last.id);
  const form = formOrThrow(last.band, last.version);
  const answered = new Map(rows.map((row) => [row.itemId, row]));
  const verdict = gradeOf(last, form, answered);
  const carried = new Set<Skill>(last.carried);
  const rules = examRules(last.band, last.rulesVersion);
  const parts = EXAM_PARTS.map((part) => {
    const skills: readonly Skill[] = part.skills;
    const ids = skills.filter((skill) => !carried.has(skill)).flatMap((skill) => form.items[skill]);
    const right = ids.filter((id) => answered.get(id)?.correct === true).length;
    return {
      part: part.part,
      passed: skills.every((skill) => verdict.skills[skill].passed),
      carried: skills.every((skill) => carried.has(skill)),
      score: part.part === 1 ? (ids.length === 0 ? 1 : right / ids.length) : right,
      of: part.part === 1 ? 1 : ids.length,
      needed:
        part.part === 1 ? rules.closedThreshold : part.part === 2 ? rules.writeCode.required : rules.debug.required,
    };
  });
  const target = examTarget(last.band);
  // The top band's exam completes the scale: no path follows it.
  const nextPath = nextBand(last.band) ? pathForBand(target) : null;
  return {
    attemptId: last.id,
    band: last.band,
    target,
    promoted: last.promoted === true,
    completesScale: nextBand(last.band) === null,
    finishedAt: last.finishedAt ?? last.startedAt,
    parts,
    skills: verdict.skills,
    nextPath,
    nextPathReady: nextPath ? pathHasContent(nextPath) : false,
    partialValidDays: rules.partialValidDays,
    training: last.promoted ? null : await trainingFor(learner, last.id, { ...options, db }),
  };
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
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const profile = await profileRepository.get(db, learner.userId);
  const path = profile?.currentPath;
  if (!path) return null;
  const band = pathBands(path).from;
  if (!hasExam(band)) return null;
  const { past, retake, rules, missed, sessionsSince } = await historyOf(learner, band, now, { ...options, db });
  const last = past.at(-1);
  if (!last || last.promoted || !last.finishedAt) return null;
  const sessions = trainingPlan(path, missed, rules.retakeAfterSessions, sessionsSince);
  return {
    band,
    attemptId: last.id,
    missed: missed.flatMap((id) => {
      const objective = getObjective(id);
      return objective ? [{ id, focus: objective.focus }] : [];
    }),
    sessions,
    next: sessions.find((session) => !session.done) ?? null,
    retry: retake.open ? null : { opensOn: retake.opensOn, sessionsMissing: retake.sessionsMissing },
  };
}
