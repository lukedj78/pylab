import { type Db, dailyUsageRepository, getDb } from "@pylab/db";
import { accessOf } from "./access.ts";
import type { Learner } from "./learner.ts";

/**
 * Per-person daily caps on what costs money each time a person sets it off: a tutor message (a hint or a traceback
 * explanation, Haiku at low effort), an exercise draft (Haiku, then the reference solution runs in the sandbox) and a
 * run in the server sandbox (practice and placement; exam hand-ins count apart, as exam_run). Correctness never costs a model call: the tests decide it.
 *
 * The numbers sit above honest use and stop a script or a shared account from running up the bill; the monthly AI
 * budget stays the cap on the whole bill. Each cap can be changed per environment with AI_DAILY_LIMIT_<KIND>
 * (e.g. AI_DAILY_LIMIT_TUTOR_MESSAGE=80).
 */
export const DAILY_LIMITS = {
  tutor_message: 50,
  /** Without access (only once billing opens): a taste of the tutor after the free placement test. */
  tutor_message_free: 10,
  exercise_draft: 20,
  server_run: 200,
  /** Exam hand-ins: kept apart from practice so practice can never leave an exam unfinishable; an attempt needs six. */
  exam_run: 40,
} as const;

export type UsageKind = keyof typeof DAILY_LIMITS;

/** The cap of one kind: AI_DAILY_LIMIT_<KIND> when it is a whole number ≥ 0, else the default. */
export function dailyLimit(kind: UsageKind, env: Record<string, string | undefined> = process.env): number {
  const raw = env[`AI_DAILY_LIMIT_${kind.toUpperCase()}`]?.trim();
  if (raw && /^\d+$/.test(raw)) return Number(raw);
  return DAILY_LIMITS[kind];
}

export type QuotaDecision = { allowed: boolean; used: number; limit: number };

export type QuotaOptions = {
  db?: Db;
  now?: Date;
  env?: Record<string, string | undefined>;
  log?: Pick<Console, "error" | "warn">;
};

/**
 * Counts one more use of `kind` for the learner today (UTC) and says whether it is within the cap. Refused attempts
 * count too. When the count cannot be read or written (the database down), the call is allowed and the failure
 * logged: a counter must not take the product down, and the monthly budget still applies.
 */
export async function consumeDailyQuota(
  learner: Learner,
  kind: UsageKind,
  options: QuotaOptions = {},
): Promise<QuotaDecision> {
  const limit = dailyLimit(kind, options.env);
  const log = options.log ?? console;
  let used: number;
  try {
    used = await dailyUsageRepository.increment(options.db ?? getDb(), learner.userId, kind, options.now ?? new Date());
  } catch (error) {
    log.error(`[usage-limit] could not count ${kind} (${error instanceof Error ? error.name : "error"}): allowed`);
    return { allowed: true, used: 0, limit };
  }
  const allowed = used <= limit;
  // One line when a person first goes over a cap today: a sign of a script or of a cap set too low.
  if (used === limit + 1) log.warn(`[usage-limit] ${JSON.stringify({ kind, limit })} reached by one learner today`);
  return { allowed, used, limit };
}

/** A daily cap was reached: the call is refused before any model or sandbox runs. */
export class DailyLimitError extends Error {
  override name = "DailyLimitError";
  constructor(
    readonly kind: UsageKind,
    readonly limit: number,
  ) {
    super(`daily limit of ${limit} ${kind} reached`);
  }
}

/**
 * One more tutor message: the full cap with access (always, in beta), the free cap without. When access cannot be
 * read, the free cap applies.
 */
export async function consumeTutorMessage(
  learner: Learner,
  options: QuotaOptions & { mode?: "beta" | "subscription" } = {},
): Promise<QuotaDecision> {
  const db = options.db ?? getDb();
  const entitled = await accessOf(learner, { db, now: options.now, mode: options.mode })
    .then((e) => e.access)
    .catch(() => false);
  return consumeDailyQuota(learner, entitled ? "tutor_message" : "tutor_message_free", { ...options, db });
}
