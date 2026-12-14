import { and, eq, sql } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { dailyUsage } from "../schema/usage.ts";

/** The UTC calendar day of `at`, as the table keys it (YYYY-MM-DD). */
export const usageDay = (at: Date) => at.toISOString().slice(0, 10);

/** The per-person daily counters (the caps on paid model calls), inside the owner's row-level-security context. */
export const dailyUsageRepository = {
  /**
   * Counts one more use of `kind` today and returns the new count, in one statement, so two requests at once cannot
   * both read the old count.
   */
  increment: (db: Db, userId: string, kind: string, at: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .insert(dailyUsage)
        .values({ userId, day: usageDay(at), kind, count: 1 })
        .onConflictDoUpdate({
          target: [dailyUsage.userId, dailyUsage.day, dailyUsage.kind],
          set: { count: sql`${dailyUsage.count} + 1` },
        })
        .returning({ count: dailyUsage.count });
      return row?.count ?? 1;
    }),

  /** Today's count of `kind`, 0 when nothing was used. */
  get: (db: Db, userId: string, kind: string, at: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select({ count: dailyUsage.count })
        .from(dailyUsage)
        .where(and(eq(dailyUsage.userId, userId), eq(dailyUsage.day, usageDay(at)), eq(dailyUsage.kind, kind)))
        .limit(1);
      return row?.count ?? 0;
    }),
};
