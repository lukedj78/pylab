import { eq, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import { sandboxUsage } from "../schema/sandbox-usage.ts";

/** The UTC calendar month of `at`, as the table keys it (YYYY-MM). */
export const sandboxMonth = (at: Date) => at.toISOString().slice(0, 7);

/**
 * The monthly count of server sandboxes created. Not user-owned (no user id, no content), so it is read and written
 * outside `withUser`.
 */
export const sandboxUsageRepository = {
  /** Counts one more sandbox in the month of `at` and returns the new count, in one statement (no lost update). */
  increment: async (db: Db, at: Date = new Date()): Promise<number> => {
    const [row] = await db
      .insert(sandboxUsage)
      .values({ month: sandboxMonth(at), count: 1 })
      .onConflictDoUpdate({ target: sandboxUsage.month, set: { count: sql`${sandboxUsage.count} + 1` } })
      .returning({ count: sandboxUsage.count });
    return row?.count ?? 1;
  },

  /** The count of the month of `at`; 0 when no sandbox was created. */
  get: async (db: Db, at: Date = new Date()): Promise<number> => {
    const [row] = await db
      .select({ count: sandboxUsage.count })
      .from(sandboxUsage)
      .where(eq(sandboxUsage.month, sandboxMonth(at)))
      .limit(1);
    return row?.count ?? 0;
  },
};
