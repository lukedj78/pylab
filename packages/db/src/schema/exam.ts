import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { BANDS, oneOf } from "./enums.ts";

/** The exams' tracks: a band's exam on the Python ladder, or the "Python for AI" track's exam (#20). */
export const EXAM_TRACKS = ["python", "ai"] as const;
export type ExamTrack = (typeof EXAM_TRACKS)[number];

/** The four skills an exam asks (@pylab/exam EXAM_SKILLS). */
export const EXAM_SKILLS = ["read_code", "write_code", "debug", "concepts"] as const;
export type ExamSkill = (typeof EXAM_SKILLS)[number];

/**
 * One sitting of a band's level-up exam (US-14, boards E1–E3). The version is picked when it starts and kept, so a
 * reload resumes the same form; the rules version and the skills carried from an earlier attempt are fixed at the
 * start too. When the last answer is in, the attempt is graded once (@pylab/exam) and the verdict stored with it: the
 * result page and a later attempt read it, never a regrade under newer rules. At most one open attempt per learner and
 * track. RLS on user_id (0004).
 *
 * `track` "ai" (#20, migration 0020): the AI track's exam. Its `band` is the band the track leaves from (P3), as for the
 * AI modules; passing it earns no band.
 */
export const examAttempts = pgTable(
  "exam_attempts",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The band whose exam this is (P1's exam promotes to P2); P3 for the AI track's exam. */
    band: text("band", { enum: BANDS }).notNull(),
    /** The Python ladder's exam, or the AI track's (#20). */
    track: text("track", { enum: EXAM_TRACKS }).notNull().default("python"),
    /** The form taken, 1-based. */
    version: integer("version").notNull(),
    /** The content version of the form taken (content_entries); null for attempts started before content moved there. */
    formContentVersion: integer("form_content_version"),
    rulesVersion: text("rules_version").notNull(),
    /** Skills passed in an earlier attempt and still valid: not asked again. */
    carried: jsonb("carried").$type<ExamSkill[]>().notNull().default(sql`'[]'::jsonb`),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** Set with finishedAt: every skill passed (now or carried). */
    promoted: boolean("promoted"),
    /** Set with finishedAt: the skills this attempt passed itself (a later attempt carries them). */
    passedNow: jsonb("passed_now").$type<ExamSkill[]>(),
    /** Set with finishedAt: the verdict per skill, as @pylab/exam gave it (score, needed, carried). */
    verdict: jsonb("verdict").$type<Record<string, unknown>>(),
    /**
     * P4–P5 (#166): while the final project's rubric is being asked of the assessor, until when that grading holds
     * the attempt (a lease, renewed before each call). Another grading (a second tab, the page's retry, the agent's
     * tool) starts only once it is null or past, so one attempt never has two assessor calls under way. Null otherwise.
     */
    assessingUntil: timestamp("assessing_until", { withTimezone: true }),
  },
  (t) => [
    index("exam_attempts_user_started_idx").on(t.userId, t.startedAt),
    uniqueIndex("exam_attempts_one_open_per_track_idx").on(t.userId, t.track).where(sql`${t.finishedAt} is null`),
    check("exam_attempts_band_check", oneOf(t.band, BANDS)),
    check("exam_attempts_track_check", oneOf(t.track, EXAM_TRACKS)),
    check("exam_attempts_version_check", sql`${t.version} between 1 and 9`),
    check(
      "exam_attempts_finished_check",
      sql`(${t.finishedAt} is null) = (${t.promoted} is null) and (${t.finishedAt} is null) = (${t.passedNow} is null)`,
    ),
  ],
);

/**
 * One answer of an exam attempt. `correct` is decided on the server: the key of a closed item, every test (hidden ones
 * included) of a code item run in the server sandbox. Append-only, one per item. RLS on user_id (0004).
 */
export const examResponses = pgTable(
  "exam_responses",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    skill: text("skill", { enum: EXAM_SKILLS }).notNull(),
    itemId: text("item_id").notNull(),
    /** The content version of the item answered (content_entries); null for answers given before content moved there. */
    itemVersion: integer("item_version"),
    /** The option picked for a closed item (0..3); null for code items. */
    choice: integer("choice"),
    correct: boolean("correct").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("exam_responses_attempt_item_unique").on(t.attemptId, t.itemId),
    index("exam_responses_user_idx").on(t.userId),
    check("exam_responses_skill_check", oneOf(t.skill, EXAM_SKILLS)),
    check("exam_responses_choice_check", sql`${t.choice} is null or ${t.choice} between 0 and 3`),
  ],
);

/** What a run of the rubric came to: the rubric met or not, or a draft the checks refused. */
export const RUBRIC_OUTCOMES = ["met", "not_met", "invalid"] as const;
export type RubricOutcome = (typeof RUBRIC_OUTCOMES)[number];

/** One criterion as a run judged it (@pylab/exam RubricEntry): the assessor's note, never an exam item's text. */
export type StoredRubricEntry = {
  criterion: string;
  met: boolean;
  line: number;
  function: string | null;
  note: string;
};

/**
 * One try of a run of the assessor's rubric on a P4–P5 final project (#164): two runs, a third when they disagree,
 * each tried at most twice when its draft fails the checks. A run that holds stores its criteria and whether the
 * rubric is met; a refused draft stores only why (`problems`). Stored as it happens, so a later grading never asks the
 * assessor again for a run that is already here, and at most six model calls are ever made for one attempt.
 * Append-only. RLS on user_id (0013).
 */
export const examRubricRuns = pgTable(
  "exam_rubric_runs",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** 1, 2, or 3 when the first two disagree. */
    run: integer("run").notNull(),
    /** 1, or 2 after a refused draft. */
    try: integer("try").notNull(),
    /** The exam rules version (and so the rubric's) that judged it: the attempt's. */
    rulesVersion: text("rules_version").notNull(),
    outcome: text("outcome", { enum: RUBRIC_OUTCOMES }).notNull(),
    /** The criteria of a run that holds; null for a refused draft. */
    criteria: jsonb("criteria").$type<StoredRubricEntry[]>(),
    /** Why a draft was refused (@pylab/exam RubricProblem); null for a run that holds. */
    problems: jsonb("problems").$type<string[]>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("exam_rubric_runs_attempt_run_try_unique").on(t.attemptId, t.run, t.try),
    index("exam_rubric_runs_user_idx").on(t.userId),
    check("exam_rubric_runs_run_check", sql`${t.run} between 1 and 3`),
    check("exam_rubric_runs_try_check", sql`${t.try} between 1 and 2`),
    check("exam_rubric_runs_outcome_check", oneOf(t.outcome, RUBRIC_OUTCOMES)),
    check(
      "exam_rubric_runs_shape_check",
      sql`(${t.outcome} = 'invalid') = (${t.criteria} is null) and (${t.outcome} = 'invalid') = (${t.problems} is not null)`,
    ),
  ],
);

/**
 * Where a call of the AI final project stands: its cost held, settled, failed at the provider (down: try again), refused
 * at the cap, or rejected by the provider as a request it will not take (the program's own mistake, nothing charged).
 */
export const AI_PROJECT_CALL_STATUSES = ["reserved", "settled", "failed", "refused", "rejected"] as const;
export type AiProjectCallStatus = (typeof AI_PROJECT_CALL_STATUSES)[number];

/**
 * One call of a learner's program to the real model in the AI exam's final project (#20, PRD Decisions 8), through
 * PyLab's endpoint. Before the call goes out its highest possible cost is held (`reserved`) under a lock on the
 * attempt, so the attempt's spend can never pass its cap; the answer settles it at the real cost, a provider failure
 * frees it (`failed`, never counted), and a call the cap refuses is kept as `refused` so the page can say why.
 * `run_id` is the sandbox run the call came from (a Run on the example or the hand-in). Append-only but for settling;
 * RLS on user_id (0020).
 */
export const aiProjectCalls = pgTable(
  "ai_project_calls",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    runId: text("run_id").notNull(),
    status: text("status", { enum: AI_PROJECT_CALL_STATUSES }).notNull(),
    /** The most the call could cost, held while it runs (USD). */
    reservedUsd: numeric("reserved_usd", { precision: 12, scale: 8, mode: "number" }).notNull(),
    /** What it cost, once settled (USD); null otherwise. */
    costUsd: numeric("cost_usd", { precision: 12, scale: 8, mode: "number" }),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (t) => [
    index("ai_project_calls_attempt_idx").on(t.attemptId),
    index("ai_project_calls_run_idx").on(t.runId),
    check("ai_project_calls_status_check", oneOf(t.status, AI_PROJECT_CALL_STATUSES)),
    check("ai_project_calls_reserved_check", sql`${t.reservedUsd} >= 0`),
    check("ai_project_calls_cost_check", sql`${t.costUsd} is null or ${t.costUsd} >= 0`),
  ],
);
