import { roleCan } from "@pylab/auth/access";
import { type Db, getDb, sandboxMonth, sandboxUsageRepository } from "@pylab/db";
import type { RunOptions, RunRequest, RunResult, SandboxRunner } from "@pylab/sandbox";
import { NotAdminError } from "./ai-spend.ts";

/**
 * The monthly count of server sandboxes created (practice confirmations, placement, exams): every "right" in practice
 * is now confirmed in the sandbox, so the hosting plan's allowance (Vercel Hobby: 5,000 creations a month) is watched
 * like the AI budget. At 80% the admin page shows an alert and one line goes to the log; the count never blocks a
 * learner (the per-person daily caps do that).
 */
export const SANDBOX_MONTHLY_ALLOWANCE = 5_000;
/** The share of the allowance at which the admin alert starts. */
export const SANDBOX_ALERT_AT = 0.8;

export type SandboxUsageOptions = {
  db?: Db;
  now?: Date;
  env?: Record<string, string | undefined>;
  log?: Pick<Console, "error" | "warn">;
};

/** The allowance: SANDBOX_MONTHLY_ALLOWANCE when it is a whole number ≥ 1 (a bigger plan), else Vercel Hobby's. */
export function sandboxAllowance(env: Record<string, string | undefined> = process.env): number {
  const raw = env.SANDBOX_MONTHLY_ALLOWANCE?.trim();
  return raw && /^[1-9]\d*$/.test(raw) ? Number(raw) : SANDBOX_MONTHLY_ALLOWANCE;
}

export type SandboxUsageState = "ok" | "warn" | "over";

export function sandboxUsageState(used: number, allowance: number): SandboxUsageState {
  if (used >= allowance) return "over";
  if (used >= allowance * SANDBOX_ALERT_AT) return "warn";
  return "ok";
}

/**
 * Counts one more sandbox created this month. Logs one line when the month first reaches 80% and one when it reaches
 * the allowance (the counter is atomic, so exactly one caller sees each value). When the count cannot be written, the
 * failure is logged and the run goes on: a counter must not take grading down.
 */
export async function recordSandboxCreation(options: SandboxUsageOptions = {}): Promise<void> {
  const log = options.log ?? console;
  try {
    const allowance = sandboxAllowance(options.env);
    const used = await sandboxUsageRepository.increment(options.db ?? getDb(), options.now ?? new Date());
    if (used === Math.ceil(allowance * SANDBOX_ALERT_AT)) {
      log.warn(`[sandbox-usage] ${JSON.stringify({ used, allowance })}: 80% of this month's sandboxes created`);
    } else if (used === allowance) {
      log.error(`[sandbox-usage] ${JSON.stringify({ used, allowance })}: this month's sandbox allowance is reached`);
    }
  } catch (error) {
    log.error(`[sandbox-usage] could not count a sandbox (${error instanceof Error ? error.name : "error"})`);
  }
}

/** A runner that counts every sandbox it creates (one per run, graded or not) before it runs. */
export function countingRunner(inner: SandboxRunner, count: () => Promise<void>): SandboxRunner {
  return {
    kind: inner.kind,
    async run(request: RunRequest, options?: RunOptions): Promise<RunResult> {
      await count();
      return inner.run(request, options);
    },
    dispose: () => inner.dispose(),
  };
}

export type SandboxUsageOverview = {
  /** `2026-12`: the UTC calendar month. */
  month: string;
  used: number;
  allowance: number;
  /** used / allowance, 0 to 1 and beyond. */
  share: number;
  state: SandboxUsageState;
};

/** This month's count against the allowance, for the admin page (permission aiSpend:read, like the AI spend). */
export async function sandboxUsageOverview(
  actor: { role: string | null },
  deps: { db: Db; now?: Date; env?: Record<string, string | undefined> },
): Promise<SandboxUsageOverview> {
  if (!roleCan(actor.role, { aiSpend: ["read"] })) throw new NotAdminError("only admins can see the sandbox count");
  const now = deps.now ?? new Date();
  const used = await sandboxUsageRepository.get(deps.db, now);
  const allowance = sandboxAllowance(deps.env);
  return {
    month: sandboxMonth(now),
    used,
    allowance,
    share: used / allowance,
    state: sandboxUsageState(used, allowance),
  };
}
