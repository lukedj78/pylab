import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import { aiUsage } from "../schema/ai-usage.ts";

/** The UTC calendar month around `at`: [first day 00:00, first day of the next month 00:00). */
export function monthBounds(at: Date): { from: Date; to: Date } {
  return {
    from: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1)),
    to: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1)),
  };
}

export type AiUsageRow = typeof aiUsage.$inferSelect;
export type NewAiUsageRow = typeof aiUsage.$inferInsert;

/** One month's spend for one task, provider and model. */
export type AiUsageGroup = {
  task: string;
  /** The kind of call (a key of AI_CALLS); null for rows that do not say. */
  purpose: string | null;
  provider: string;
  model: string;
  usd: number;
  calls: number;
  fallbackCalls: number;
  /** Calls whose model had no known price: their cost is not in `usd`. */
  unpricedCalls: number;
  /** Calls recorded without a reference to who asked (rows from before #126 and #149, or without a session). */
  anonymousCalls: number;
  inputTokens: number;
  outputTokens: number;
};

/** One UTC day's spend, all providers. */
export type AiUsageDay = { day: string; usd: number; calls: number };

/** One month's spend for one provider. */
/** One UTC week (starting Monday): its spend and how many distinct people (by reference) made a call. */
export type AiUsageWeek = { week: string; usd: number; users: number };

export type AiUsageMonth = { month: string; provider: string; usd: number; calls: number };

const usd = sql<number>`coalesce(sum(${aiUsage.costUsd}), 0)`.mapWith(Number);
const calls = sql<number>`count(*)`.mapWith(Number);

/**
 * The AI spend ledger. Not user-owned (no user id, no content), so it is read and written outside `withUser`; the
 * application role may only insert and select (0001).
 */
export const aiUsageRepository = {
  record: async (db: Db, row: NewAiUsageRow) => {
    await db.insert(aiUsage).values(row);
  },

  /** Estimated USD spent in the UTC calendar month of `at`, with one provider or with all of them. */
  monthTotal: async (db: Db, input: { at?: Date; provider?: string } = {}) => {
    const { from, to } = monthBounds(input.at ?? new Date());
    const [row] = await db
      .select({ usd })
      .from(aiUsage)
      .where(
        and(
          gte(aiUsage.at, from),
          lt(aiUsage.at, to),
          input.provider ? eq(aiUsage.provider, input.provider) : undefined,
        ),
      );
    return row?.usd ?? 0;
  },

  /** The month of `at` by task, provider and model, most expensive first. */
  monthBreakdown: (db: Db, at: Date = new Date()): Promise<AiUsageGroup[]> => {
    const { from, to } = monthBounds(at);
    return db
      .select({
        task: aiUsage.task,
        purpose: aiUsage.purpose,
        provider: aiUsage.provider,
        model: aiUsage.model,
        usd,
        calls,
        fallbackCalls: sql<number>`count(*) filter (where ${aiUsage.fallback})`.mapWith(Number),
        unpricedCalls: sql<number>`count(*) filter (where ${aiUsage.costUsd} is null)`.mapWith(Number),
        anonymousCalls: sql<number>`count(*) filter (where ${aiUsage.userRef} is null)`.mapWith(Number),
        inputTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens}), 0)`.mapWith(Number),
        outputTokens: sql<number>`coalesce(sum(${aiUsage.outputTokens}), 0)`.mapWith(Number),
      })
      .from(aiUsage)
      .where(and(gte(aiUsage.at, from), lt(aiUsage.at, to)))
      .groupBy(aiUsage.task, aiUsage.purpose, aiUsage.provider, aiUsage.model)
      .orderBy(desc(usd), aiUsage.task, aiUsage.purpose, aiUsage.model);
  },

  /**
   * Spend per month and provider over the `months` calendar months that end with the month of `at` (UTC), oldest
   * first. Months without a call have no row.
   */
  monthlyTotals: (db: Db, input: { months: number; at?: Date }): Promise<AiUsageMonth[]> => {
    const at = input.at ?? new Date();
    const from = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - (input.months - 1), 1));
    const { to } = monthBounds(at);
    const month = sql<string>`to_char(${aiUsage.at} at time zone 'UTC', 'YYYY-MM')`;
    return db
      .select({ month, provider: aiUsage.provider, usd, calls })
      .from(aiUsage)
      .where(and(gte(aiUsage.at, from), lt(aiUsage.at, to)))
      .groupBy(month, aiUsage.provider)
      .orderBy(month, aiUsage.provider);
  },

  /**
   * Spend per UTC day over the `days` days that end with the day of `at`, oldest first, every day present (a day
   * without calls is 0), all providers: the numbers of the month total, cut by day.
   */
  dailyTotals: async (db: Db, input: { days: number; at?: Date }): Promise<AiUsageDay[]> => {
    const at = input.at ?? new Date();
    const last = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
    const from = new Date(last - (input.days - 1) * 86_400_000);
    const to = new Date(last + 86_400_000);
    const day = sql<string>`to_char(${aiUsage.at} at time zone 'UTC', 'YYYY-MM-DD')`;
    const rows = await db
      .select({ day, usd, calls })
      .from(aiUsage)
      .where(and(gte(aiUsage.at, from), lt(aiUsage.at, to)))
      .groupBy(day);
    const byDay = new Map(rows.map((r) => [r.day, r]));
    return Array.from({ length: input.days }, (_, i) => {
      const key = new Date(from.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      return { day: key, usd: byDay.get(key)?.usd ?? 0, calls: byDay.get(key)?.calls ?? 0 };
    });
  },

  /**
   * Spend and distinct people per UTC week (Monday to Sunday) over the `weeks` weeks that end with the week of `at`,
   * oldest first, every week present (a week without calls is 0). Counts and money only, never a reference.
   */
  weeklyTotals: async (db: Db, input: { weeks: number; at?: Date }): Promise<AiUsageWeek[]> => {
    const at = input.at ?? new Date();
    const today = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
    const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * 86_400_000;
    const from = new Date(monday - (input.weeks - 1) * 7 * 86_400_000);
    const to = new Date(monday + 7 * 86_400_000);
    const week = sql<string>`to_char(date_trunc('week', ${aiUsage.at} at time zone 'UTC'), 'YYYY-MM-DD')`;
    const rows = await db
      .select({ week, usd, users: sql<number>`count(distinct ${aiUsage.userRef})::int` })
      .from(aiUsage)
      .where(and(gte(aiUsage.at, from), lt(aiUsage.at, to)))
      .groupBy(week);
    const byWeek = new Map(rows.map((r) => [r.week, r]));
    return Array.from({ length: input.weeks }, (_, i) => {
      const key = new Date(from.getTime() + i * 7 * 86_400_000).toISOString().slice(0, 10);
      return { week: key, usd: byWeek.get(key)?.usd ?? 0, users: byWeek.get(key)?.users ?? 0 };
    });
  },

  /** How many distinct people (by their irreversible reference) made a call in the UTC month of `at`. */
  distinctUsersInMonth: async (db: Db, at: Date = new Date()): Promise<number> => {
    const { from, to } = monthBounds(at);
    const [row] = await db
      .select({ n: sql<number>`count(distinct ${aiUsage.userRef})::int` })
      .from(aiUsage)
      .where(and(gte(aiUsage.at, from), lt(aiUsage.at, to)));
    return row?.n ?? 0;
  },
};
