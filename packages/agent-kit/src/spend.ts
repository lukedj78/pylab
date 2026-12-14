import { createHmac } from "node:crypto";
import type { ModelTask } from "./config.ts";

/**
 * Spend tracking for model calls: an estimate in USD from each call's token usage, kept per calendar month (UTC), per
 * provider and per task, and checked against the monthly Anthropic budget.
 *
 * It is an estimate: list prices, no discounts or credits. The authoritative figure is the Anthropic Cost API
 * (`pnpm --filter @pylab/agent-kit ai:spend`) and, for the Gateway, the Vercel AI Gateway dashboard.
 */

/**
 * USD per million tokens, global list prices (checked 2026-12-10 against the AI Gateway catalog, which lists Anthropic's
 * prices). Regional inference (e.g. EU) costs 10% more and is not counted here.
 */
export type ModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
  /** 5-minute cache writes. */
  cacheWrite: number;
  /** Prompts above this many input tokens bill at the long-context prices below. */
  longContext?: { above: number; input: number; output: number; cacheRead: number; cacheWrite: number };
};

/** Keyed by Anthropic API id; Gateway ids are mapped back to these. */
export const CLAUDE_PRICES: Record<string, ModelPrice> = {
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite: 0.125,
    longContext: { above: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 },
  },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
};

export type TokenUsage = {
  /** Every input token, cached or not. */
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
};

/** Estimated USD for one call, or undefined for a model without a known price. */
export function estimateCostUsd(anthropicModelId: string, usage: TokenUsage): number | undefined {
  const price = CLAUDE_PRICES[anthropicModelId];
  if (!price) return undefined;
  const long = price.longContext && usage.inputTokens > price.longContext.above ? price.longContext : undefined;
  const input = long?.input ?? price.input;
  const output = long?.output ?? price.output;
  const cacheRead = long?.cacheRead ?? price.cacheRead;
  const cacheWrite = long?.cacheWrite ?? price.cacheWrite;
  const uncached = Math.max(0, usage.inputTokens - usage.cacheReadTokens - usage.cacheWriteTokens);
  const usd =
    uncached * input +
    usage.cacheReadTokens * cacheRead +
    usage.cacheWriteTokens * cacheWrite +
    usage.outputTokens * output;
  return usd / 1_000_000;
}

export type SpendProvider = "anthropic" | "gateway" | "openai-compatible";

/** What the spend was for: a model task. */
export type SpendTask = ModelTask;

export type SpendEntry = {
  at: Date;
  task: SpendTask;
  provider: SpendProvider;
  /** The id the provider was called with. */
  modelId: string;
  usage: TokenUsage;
  /** Undefined when the model has no known price. */
  usd?: number;
  /** True when the call went to the fallback route instead of Anthropic. */
  fallback: boolean;
  /** The kind of call (a key of AI_CALLS, e.g. `hint`), when the caller said; null for calls that do not. */
  purpose?: string;
  /** Who asked, as an irreversible reference (`userRefOf`), never a user id. */
  userRef?: string;
};

/**
 * A reference to a person for the spend ledger: the HMAC of their user id under the server secret, cut to 16 hex
 * characters. It lets the ledger count distinct people in a month, and nothing else: it holds no id, cannot be turned
 * back into one without the secret, and no page shows it. Undefined without a secret (tests, a bare script): the call is
 * then recorded without a person.
 */
export function userRefOf(userId: string, env: Record<string, string | undefined> = process.env): string | undefined {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) return undefined;
  return createHmac("sha256", `${secret}:ai-spend`).update(userId).digest("hex").slice(0, 16);
}

/** `2026-12` for any instant in December 2026, UTC. */
export const monthKey = (at: Date) => at.toISOString().slice(0, 7);

export type MonthSummary = {
  month: string;
  totalUsd: number;
  byProvider: Partial<Record<SpendProvider, number>>;
  byTask: Partial<Record<SpendTask, number>>;
  byModel: Record<string, number>;
  calls: number;
  fallbackCalls: number;
};

/**
 * Where spend entries are kept. The default keeps them in the process (lost on restart, one per serverless instance),
 * which is enough for the budget switch on one instance and for the logs; a database-backed ledger, shared by every
 * instance, plugs in with `setSpendLedger`.
 */
export interface SpendLedger {
  record(entry: SpendEntry): void | Promise<void>;
  /** Estimated USD spent with a provider in the month of `at`. */
  monthToDate(provider: SpendProvider, at?: Date): number | Promise<number>;
  summary(at?: Date): MonthSummary | Promise<MonthSummary>;
}

export class MemorySpendLedger implements SpendLedger {
  private readonly entries: SpendEntry[] = [];

  record(entry: SpendEntry) {
    this.entries.push(entry);
  }

  monthToDate(provider: SpendProvider, at = new Date()) {
    const month = monthKey(at);
    let usd = 0;
    for (const e of this.entries) if (e.provider === provider && monthKey(e.at) === month) usd += e.usd ?? 0;
    return usd;
  }

  summary(at = new Date()): MonthSummary {
    const month = monthKey(at);
    const s: MonthSummary = { month, totalUsd: 0, byProvider: {}, byTask: {}, byModel: {}, calls: 0, fallbackCalls: 0 };
    for (const e of this.entries) {
      if (monthKey(e.at) !== month) continue;
      const usd = e.usd ?? 0;
      s.totalUsd += usd;
      s.byProvider[e.provider] = (s.byProvider[e.provider] ?? 0) + usd;
      s.byTask[e.task] = (s.byTask[e.task] ?? 0) + usd;
      s.byModel[e.modelId] = (s.byModel[e.modelId] ?? 0) + usd;
      s.calls += 1;
      if (e.fallback) s.fallbackCalls += 1;
    }
    return s;
  }
}

const g = globalThis as unknown as { __pylabSpendLedger?: SpendLedger };

export function getSpendLedger(): SpendLedger {
  g.__pylabSpendLedger ??= new MemorySpendLedger();
  return g.__pylabSpendLedger;
}

/** Use another ledger (a database-backed one, or a fresh one in tests). */
export function setSpendLedger(ledger: SpendLedger | undefined) {
  g.__pylabSpendLedger = ledger;
}
