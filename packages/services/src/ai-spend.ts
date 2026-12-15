import {
  AI_CALLS,
  type BudgetConfig,
  DEFAULT_USD_PER_EUR,
  eurosToUsd,
  MemorySpendLedger,
  type MonthSummary,
  monthKey,
  readUsdPerEur,
  type SpendEntry,
  type SpendLedger,
  type SpendProvider,
  type SpendTask,
  setSpendLedger,
  usdToEuros,
} from "@pylab/agent-kit";
import { roleCan } from "@pylab/auth/access";
import type { Caller } from "@pylab/contracts";
import {
  type AiUsageGroup,
  adminAuditRepository,
  adminUsersRepository,
  aiUsageRepository,
  type Db,
  getDb,
  monthBounds,
  settingsRepository,
} from "@pylab/db";
import { type AdminActor, NotAllowedError } from "./invites.ts";

export type DatabaseSpendLedgerOptions = {
  /** Lazy: the database is opened on the first call, never at import or build time. */
  db: () => Db;
  /**
   * How long a month's total read from the database is reused before it is read again. The budget switch asks on
   * every Anthropic call; in between, this instance adds its own calls to the cached total, so only other instances'
   * spend can be up to this late.
   */
  cacheMs?: number;
  now?: () => Date;
  log?: Pick<Console, "info" | "error">;
};

const errorName = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/**
 * The spend ledger on the `ai_usage` table, shared by every server instance. When the database does not
 * answer, a call is never held up or lost: what could not be written is kept in this instance's memory and still
 * counts toward the budget here, and the failure is logged once until the database answers again.
 */
export function createDatabaseSpendLedger(options: DatabaseSpendLedgerOptions): SpendLedger {
  const cacheMs = options.cacheMs ?? 30_000;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? console;
  /** Calls that could not be written: counted here, on this instance, so the budget still sees them. */
  const unwritten = new MemorySpendLedger();
  const totals = new Map<string, { usd: number; readAt: number }>();
  let failing = false;

  const failed = (what: string, error: unknown) => {
    if (!failing) {
      log.error(
        `[ai-spend] the spend table did not answer (${what}: ${errorName(error)}); counting in this instance's memory until it does`,
      );
    }
    failing = true;
  };
  const answered = () => {
    if (failing) log.info("[ai-spend] the spend table answers again");
    failing = false;
  };

  return {
    async record(entry: SpendEntry) {
      const cached = totals.get(`${monthKey(entry.at)}:${entry.provider}`);
      if (cached) cached.usd += entry.usd ?? 0;
      try {
        await aiUsageRepository.record(options.db(), {
          at: entry.at,
          task: entry.task,
          provider: entry.provider,
          model: entry.modelId,
          inputTokens: entry.usage.inputTokens,
          cacheReadTokens: entry.usage.cacheReadTokens,
          cacheWriteTokens: entry.usage.cacheWriteTokens,
          outputTokens: entry.usage.outputTokens,
          costUsd: entry.usd ?? null,
          fallback: entry.fallback,
          purpose: entry.purpose ?? null,
          userRef: entry.userRef ?? null,
        });
        answered();
      } catch (error) {
        failed("record", error);
        unwritten.record(entry);
      }
    },

    async monthToDate(provider: SpendProvider, at = now()) {
      const key = `${monthKey(at)}:${provider}`;
      const cached = totals.get(key);
      const t = now().getTime();
      if (cached && t - cached.readAt < cacheMs) return cached.usd;
      try {
        const stored = await aiUsageRepository.monthTotal(options.db(), { at, provider });
        answered();
        const usd = stored + unwritten.monthToDate(provider, at);
        totals.set(key, { usd, readAt: t });
        return usd;
      } catch (error) {
        failed("read", error);
        // The last total read (with this instance's calls since added), else what this instance spent.
        return cached?.usd ?? unwritten.monthToDate(provider, at);
      }
    },

    async summary(at = now()): Promise<MonthSummary> {
      try {
        const groups = await aiUsageRepository.monthBreakdown(options.db(), at);
        answered();
        const s = summarize(monthKey(at), groups);
        const extra = unwritten.summary(at);
        if (extra.calls === 0) return s;
        return mergeSummaries(s, extra);
      } catch (error) {
        failed("summary", error);
        return unwritten.summary(at);
      }
    },
  };
}

function summarize(month: string, groups: AiUsageGroup[]): MonthSummary {
  const s: MonthSummary = { month, totalUsd: 0, byProvider: {}, byTask: {}, byModel: {}, calls: 0, fallbackCalls: 0 };
  for (const g of groups) {
    const provider = g.provider as SpendProvider;
    const task = g.task as SpendTask;
    s.totalUsd += g.usd;
    s.byProvider[provider] = (s.byProvider[provider] ?? 0) + g.usd;
    s.byTask[task] = (s.byTask[task] ?? 0) + g.usd;
    s.byModel[g.model] = (s.byModel[g.model] ?? 0) + g.usd;
    s.calls += g.calls;
    s.fallbackCalls += g.fallbackCalls;
  }
  return s;
}

function mergeSummaries(a: MonthSummary, b: MonthSummary): MonthSummary {
  const add = <K extends string>(x: Partial<Record<K, number>>, y: Partial<Record<K, number>>) => {
    const out: Partial<Record<K, number>> = { ...x };
    for (const [k, v] of Object.entries(y) as [K, number][]) out[k] = (out[k] ?? 0) + v;
    return out;
  };
  return {
    month: a.month,
    totalUsd: a.totalUsd + b.totalUsd,
    byProvider: add(a.byProvider, b.byProvider),
    byTask: add(a.byTask, b.byTask),
    byModel: add(a.byModel, b.byModel) as Record<string, number>,
    calls: a.calls + b.calls,
    fallbackCalls: a.fallbackCalls + b.fallbackCalls,
  };
}

const g = globalThis as unknown as { __pylabDbSpendLedger?: boolean };

/**
 * Makes the `ai_usage` table the process's spend ledger: every metered model call is
 * written there, and the budget switch reads the month's total from it. Call it once at startup (the web app's
 * instrumentation, the agent's entry); a second call does nothing. The database is opened on the first call.
 */
export function installDatabaseSpendLedger(db: () => Db = getDb) {
  if (g.__pylabDbSpendLedger) return;
  g.__pylabDbSpendLedger = true;
  setSpendLedger(createDatabaseSpendLedger({ db }));
}

/** The caller may not see the admin pages. Pages answer 404, so nobody learns that they exist. */
export class NotAdminError extends Error {
  override name = "NotAdminError";
}

export type BudgetState = "none" | "ok" | "warn" | "over";

export type AiSpendOverview = {
  /** `2026-12`: the UTC calendar month shown. */
  month: string;
  /** True for the month that is still running. */
  current: boolean;
  totalUsd: number;
  calls: number;
  fallbackCalls: number;
  /** Calls whose model has no known price: not in the totals. */
  unpricedCalls: number;
  /** Provider, most expensive first. */
  byProvider: { provider: string; usd: number; calls: number }[];
  /** Agent (task), most expensive first. */
  byTask: { task: string; usd: number; calls: number; fallbackCalls: number }[];
  /** Model and the provider it was called through, most expensive first. */
  byModel: {
    model: string;
    provider: string;
    usd: number;
    calls: number;
    inputTokens: number;
    outputTokens: number;
  }[];
  budget: {
    /** Undefined when AI_ANTHROPIC_MONTHLY_BUDGET_USD is not set. */
    limitUsd?: number;
    warnAt: number;
    anthropicUsd: number;
    /** Anthropic spend over the limit, 0 to 1 and beyond; undefined without a limit. */
    share?: number;
    state: BudgetState;
  };
  /** The last months, oldest first, the shown month last; a month without calls is 0. */
  history: { month: string; anthropicUsd: number; gatewayUsd: number; otherUsd: number; totalUsd: number }[];
  /** Months that can be opened, newest first (the history's months). */
  months: string[];
};

export type AiSpendServiceDeps = {
  db: Db;
  /**
   * Whether the caller may read the AI spend (permission aiSpend:read, packages/auth/src/access.ts), from their role
   * in the database. Asked on every overview, after the page's own gate.
   */
  canRead: (caller: Caller) => boolean | Promise<boolean>;
  budget: () => BudgetConfig;
  now?: () => Date;
  /** How many months the history shows, the current one included. Default 6. */
  historyMonths?: number;
};

export type AiSpendService = {
  /** The month `month` (`YYYY-MM`) or, when it is missing, malformed or in the future, the current one. */
  overview(caller: Caller, month?: string | null): Promise<AiSpendOverview>;
};

export function budgetState(anthropicUsd: number, budget: BudgetConfig): BudgetState {
  const limit = budget.anthropicMonthlyUsd;
  if (!limit) return "none";
  if (anthropicUsd >= limit) return "over";
  if (anthropicUsd >= limit * budget.warnAt) return "warn";
  return "ok";
}

const sum = <T>(rows: T[], by: (row: T) => string, pick: (row: T) => Record<string, number>) => {
  const out = new Map<string, Record<string, number>>();
  for (const row of rows) {
    const key = by(row);
    const acc = out.get(key) ?? {};
    for (const [k, v] of Object.entries(pick(row))) acc[k] = (acc[k] ?? 0) + v;
    out.set(key, acc);
  }
  return out;
};

/**
 * The AI spend page's data: a month by agent, provider and model, the Anthropic spend against the monthly
 * budget, and the last months. Estimates at list prices from the ledger, not the invoice. Admins only.
 */
export function createAiSpendService(deps: AiSpendServiceDeps): AiSpendService {
  const now = deps.now ?? (() => new Date());
  const historyMonths = deps.historyMonths ?? 6;
  return {
    async overview(caller, requested) {
      if (!(await deps.canRead(caller))) throw new NotAdminError("only admins can see AI spend");
      const today = now();
      const currentMonth = monthKey(today);
      const picked = requested?.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
      const month = picked && requested && requested <= currentMonth ? requested : currentMonth;
      // The middle of the month: any instant in it selects it.
      const at = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15));

      const [groups, monthly] = await Promise.all([
        aiUsageRepository.monthBreakdown(deps.db, at),
        aiUsageRepository.monthlyTotals(deps.db, { months: historyMonths, at: today }),
      ]);

      const byProvider = [
        ...sum(
          groups,
          (r) => r.provider,
          (r) => ({ usd: r.usd, calls: r.calls }),
        ),
      ]
        .map(([provider, v]) => ({ provider, usd: v.usd ?? 0, calls: v.calls ?? 0 }))
        .sort((a, b) => b.usd - a.usd);
      const byTask = [
        ...sum(
          groups,
          (r) => r.task,
          (r) => ({ usd: r.usd, calls: r.calls, fallbackCalls: r.fallbackCalls }),
        ),
      ]
        .map(([task, v]) => ({ task, usd: v.usd ?? 0, calls: v.calls ?? 0, fallbackCalls: v.fallbackCalls ?? 0 }))
        .sort((a, b) => b.usd - a.usd);
      const byModel = [
        ...sum(
          groups,
          (r) => `${r.provider}\u0000${r.model}`,
          (r) => ({ usd: r.usd, calls: r.calls, inputTokens: r.inputTokens, outputTokens: r.outputTokens }),
        ),
      ]
        .map(([key, v]) => {
          const [provider = "", model = ""] = key.split("\u0000");
          return {
            model,
            provider,
            usd: v.usd ?? 0,
            calls: v.calls ?? 0,
            inputTokens: v.inputTokens ?? 0,
            outputTokens: v.outputTokens ?? 0,
          };
        })
        .sort((a, b) => b.usd - a.usd);

      const budget = deps.budget();
      const anthropicUsd = byProvider.find((p) => p.provider === "anthropic")?.usd ?? 0;
      const limit = budget.anthropicMonthlyUsd;

      const history: AiSpendOverview["history"] = [];
      for (let i = historyMonths - 1; i >= 0; i--) {
        const key = monthKey(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 15)));
        const rows = monthly.filter((r) => r.month === key);
        const of = (provider: string) => rows.find((r) => r.provider === provider)?.usd ?? 0;
        const totalUsd = rows.reduce((t, r) => t + r.usd, 0);
        const anthropic = of("anthropic");
        const gateway = of("gateway");
        history.push({
          month: key,
          anthropicUsd: anthropic,
          gatewayUsd: gateway,
          otherUsd: totalUsd - anthropic - gateway,
          totalUsd,
        });
      }

      return {
        month,
        current: month === currentMonth,
        totalUsd: groups.reduce((t, r) => t + r.usd, 0),
        calls: groups.reduce((t, r) => t + r.calls, 0),
        fallbackCalls: groups.reduce((t, r) => t + r.fallbackCalls, 0),
        unpricedCalls: groups.reduce((t, r) => t + r.unpricedCalls, 0),
        byProvider,
        byTask,
        byModel,
        budget: {
          ...(limit ? { limitUsd: limit, share: anthropicUsd / limit } : {}),
          warnAt: budget.warnAt,
          anthropicUsd,
          state: budgetState(anthropicUsd, budget),
        },
        history,
        months: history.map((h) => h.month).reverse(),
      };
    },
  };
}

export type AiSpendDashboard = {
  month: string;
  /** All providers, the ledger's month total. */
  monthUsd: number;
  monthCalls: number;
  todayUsd: number;
  todayCalls: number;
  /**
   * People active in the month: the people who made a call, counted from the ledger's irreversible references when
   * every call of the month has one. While some do not (rows from before the references, or calls without a session),
   * the larger of that count and the people who used a session in the month.
   */
  activeUsers: number;
  /** The month's total over the active users; null while nobody was active. */
  perActiveUserUsd: number | null;
  /** Calls whose model has no known price: not in the totals. */
  unpricedCalls: number;
  /** The AI cost target per active user per month, in US dollars (`aiCostThresholdUsd`). */
  thresholdUsd: number;
  /** The cost per active user has reached the threshold; false while nobody was active. */
  overThreshold: boolean;
  budget: AiSpendOverview["budget"];
  /** The last 7 UTC days, oldest first, today last. */
  days: { day: string; usd: number; calls: number }[];
  /** The AI project's cap per student per attempt, in euros (`aiProjectCapEur`), and the same in dollars at `usdPerEur`. */
  projectCapEur: number;
  projectCapUsd: number;
  /** The one rate between the ledger (dollars) and the cap (euros): dollars for one euro. */
  usdPerEur: number;
  /** The month's AI-project calls and cost, always there: zero until the final project (#235) calls a model. */
  project: { calls: number; usd: number; eur: number };
  /**
   * By kind of call (`purpose`, null for rows that do not say) and model, most expensive first. The AI project's
   * purpose is always a row of its own, at zero when nobody has used it.
   */
  functions: { purpose: string | null; task: string; model: string; calls: number; usd: number }[];
};

/**
 * The AI spend page (I4): this month, today, the cost per active user, the last 7 days and the month by function, all
 * summed from the `ai_usage` ledger so they equal its `[ai-spend]` lines. Estimates at list prices. Admins only.
 */
export async function aiSpendDashboard(
  actor: { role: string | null },
  deps: { db: Db; budget: BudgetConfig; now?: Date; usdPerEur?: number },
): Promise<AiSpendDashboard> {
  if (!roleCan(actor.role, { aiSpend: ["read"] })) throw new NotAdminError("only admins can see AI spend");
  const now = deps.now ?? new Date();
  const { from, to } = monthBounds(now);
  const usdPerEur = deps.usdPerEur ?? safeUsdPerEur();
  const [groups, days, spenders, signedIn, thresholdUsd, projectCapEur] = await Promise.all([
    aiUsageRepository.monthBreakdown(deps.db, now),
    aiUsageRepository.dailyTotals(deps.db, { days: 7, at: now }),
    aiUsageRepository.distinctUsersInMonth(deps.db, now),
    adminUsersRepository.activeCount(deps.db, { from, to }),
    aiCostThresholdUsd(deps.db),
    aiProjectCapEur(deps.db),
  ]);
  const everyCallHasAPerson = groups.length > 0 && groups.every((r) => r.anonymousCalls === 0);
  const activeUsers = everyCallHasAPerson ? spenders : Math.max(spenders, signedIn);
  const monthUsd = groups.reduce((t, r) => t + r.usd, 0);
  const anthropicUsd = groups.filter((r) => r.provider === "anthropic").reduce((t, r) => t + r.usd, 0);
  const limit = deps.budget.anthropicMonthlyUsd;
  const merged = new Map<string, AiSpendDashboard["functions"][number]>();
  for (const r of groups) {
    const key = `${r.purpose ?? ""}\u0000${r.task}\u0000${r.model}`;
    const row = merged.get(key) ?? { purpose: r.purpose, task: r.task, model: r.model, calls: 0, usd: 0 };
    row.calls += r.calls;
    row.usd += r.usd;
    merged.set(key, row);
  }
  const projectRows = [...merged.values()].filter((r) => r.purpose === AI_PROJECT_PURPOSE);
  const project = {
    calls: projectRows.reduce((t, r) => t + r.calls, 0),
    usd: projectRows.reduce((t, r) => t + r.usd, 0),
    eur: usdToEuros(
      projectRows.reduce((t, r) => t + r.usd, 0),
      usdPerEur,
    ),
  };
  if (projectRows.length === 0) {
    merged.set(AI_PROJECT_PURPOSE, {
      purpose: AI_PROJECT_PURPOSE,
      task: AI_CALLS[AI_PROJECT_PURPOSE].task,
      model: "",
      calls: 0,
      usd: 0,
    });
  }
  const today = days[days.length - 1];
  return {
    month: monthKey(now),
    monthUsd,
    monthCalls: groups.reduce((t, r) => t + r.calls, 0),
    todayUsd: today?.usd ?? 0,
    todayCalls: today?.calls ?? 0,
    activeUsers,
    perActiveUserUsd: activeUsers > 0 ? monthUsd / activeUsers : null,
    unpricedCalls: groups.reduce((t, r) => t + r.unpricedCalls, 0),
    thresholdUsd,
    overThreshold: activeUsers > 0 && monthUsd / activeUsers >= thresholdUsd,
    projectCapEur,
    projectCapUsd: eurosToUsd(projectCapEur, usdPerEur),
    usdPerEur,
    project,
    budget: {
      ...(limit ? { limitUsd: limit, share: anthropicUsd / limit } : {}),
      warnAt: deps.budget.warnAt,
      anthropicUsd,
      state: budgetState(anthropicUsd, deps.budget),
    },
    days,
    functions: [...merged.values()].sort((a, b) => b.usd - a.usd),
  };
}

/** The AI cost target per active user per month, in US dollars, until an admin sets another (US-17). */
export const DEFAULT_AI_COST_THRESHOLD_USD = 1;
/** The largest threshold the field accepts: a typing slip such as 1000000 is an error, not a setting. */
export const MAX_AI_COST_THRESHOLD_USD = 1000;
const THRESHOLD_KEY = "ai_cost_threshold_usd";

/** The threshold an admin set, or 1 dollar when none is stored (or the stored value is not a positive number). */
export async function aiCostThresholdUsd(db: Db = getDb()): Promise<number> {
  const stored = await settingsRepository.get(db, THRESHOLD_KEY);
  return typeof stored === "number" && Number.isFinite(stored) && stored > 0 ? stored : DEFAULT_AI_COST_THRESHOLD_USD;
}

/** A positive amount in dollars up to the maximum, or null: what the field accepts. Cents at most. */
export function cleanAiCostThreshold(value: unknown): number | null {
  // Plain decimals only (a comma or a point, up to two decimals): never "1,000", "1e2" or "0x10", which Number() reads otherwise.
  if (typeof value === "string" && !/^\d+([.,]\d{1,2})?$/.test(value.trim())) return null;
  const n = typeof value === "string" ? Number(value.trim().replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n > MAX_AI_COST_THRESHOLD_USD) return null;
  const cents = Math.round(n * 100) / 100;
  return cents > 0 ? cents : null;
}

/**
 * Sets the threshold and records who changed it, the value before and the value after, in `admin_audit`. Admins only
 * (permission aiSpend:configure, checked by permission and not by role name). Returns the value saved.
 */
export async function setAiCostThreshold(actor: AdminActor, value: unknown, db: Db = getDb()): Promise<number> {
  if (!roleCan(actor.role, { aiSpend: ["read", "configure"] })) throw new NotAllowedError();
  const next = cleanAiCostThreshold(value);
  if (next === null) throw new RangeError("the AI cost threshold must be a positive amount in dollars");
  // One transaction: the value before, the change and its audit line stand or fall together.
  await db.transaction(async (tx) => {
    const trx = tx as unknown as Db;
    const before = await aiCostThresholdUsd(trx);
    await settingsRepository.set(trx, THRESHOLD_KEY, next, actor.userId);
    await adminAuditRepository.record(trx, {
      action: "set-ai-cost-threshold",
      actorUserId: actor.userId,
      targetUserId: null,
      detail: { from: before, to: next },
    });
  });
  return next;
}

/** The configured rate, or the default when AI_USD_PER_EUR is malformed: a typo there must not take the spend pages down. */
function safeUsdPerEur(): number {
  try {
    return readUsdPerEur();
  } catch (error) {
    console.error(
      "[ai-spend] AI_USD_PER_EUR is not valid, using the default rate",
      error instanceof Error ? error.message : error,
    );
    return DEFAULT_USD_PER_EUR;
  }
}

/** The AI project's cap per student per attempt, in euros, until an admin sets another (PRD Decisions 8, US-22). */
export const DEFAULT_AI_PROJECT_CAP_EUR = 1;
/** What the field accepts: from 0,10 to 10,00 euros. */
export const MIN_AI_PROJECT_CAP_EUR = 0.1;
export const MAX_AI_PROJECT_CAP_EUR = 10;
const PROJECT_CAP_KEY = "ai_project_cap_eur";
/** The purpose (`AI_CALLS`) of the call the cap limits: the AI track's final project. */
export const AI_PROJECT_PURPOSE = "ai_project" as const;

/**
 * The cap an admin set, in euros, or 1 euro when none is stored (or the stored value is outside the allowed range).
 * The only reader of the setting: the final project (#235) and the opening screen (#230) both call it.
 */
export async function aiProjectCapEur(db: Db = getDb()): Promise<number> {
  const stored = await settingsRepository.get(db, PROJECT_CAP_KEY);
  return typeof stored === "number" && inProjectCapRange(stored) ? stored : DEFAULT_AI_PROJECT_CAP_EUR;
}

/** The same cap in dollars, the ledger's unit, at the configured rate (AI_USD_PER_EUR). */
export async function aiProjectCapUsd(db: Db = getDb(), usdPerEur: number = readUsdPerEur()): Promise<number> {
  return eurosToUsd(await aiProjectCapEur(db), usdPerEur);
}

const inProjectCapRange = (n: number) =>
  Number.isFinite(n) && n >= MIN_AI_PROJECT_CAP_EUR && n <= MAX_AI_PROJECT_CAP_EUR;

/** A plain amount in euros from 0,10 to 10,00, a comma or a point, two decimals at most, or null: what the field accepts. */
export function cleanAiProjectCap(value: unknown): number | null {
  if (typeof value === "string" && !/^\d+([.,]\d{1,2})?$/.test(value.trim())) return null;
  const n = typeof value === "string" ? Number(value.trim().replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const cents = Math.round(n * 100) / 100;
  return Math.abs(cents - n) < 1e-9 && inProjectCapRange(cents) ? cents : null;
}

/**
 * Sets the AI project cap and records who changed it, the value before and the value after, in `admin_audit`. Admins
 * only (permission aiSpend:configure). Returns the value saved.
 */
export async function setAiProjectCap(actor: AdminActor, value: unknown, db: Db = getDb()): Promise<number> {
  if (!roleCan(actor.role, { aiSpend: ["read", "configure"] })) throw new NotAllowedError();
  const next = cleanAiProjectCap(value);
  if (next === null) throw new RangeError("the AI project cap must be from 0.10 to 10.00 euros");
  await db.transaction(async (tx) => {
    const trx = tx as unknown as Db;
    const before = await aiProjectCapEur(trx);
    await settingsRepository.set(trx, PROJECT_CAP_KEY, next, actor.userId);
    await adminAuditRepository.record(trx, {
      action: "set-ai-project-cap",
      actorUserId: actor.userId,
      targetUserId: null,
      detail: { from: before, to: next },
    });
  });
  return next;
}
