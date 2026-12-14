import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { learnerMilestones } from "../schema/milestones.ts";

export type LearnerMilestoneRow = typeof learnerMilestones.$inferSelect;

export const milestoneRepository = {
  /** The learner's earned milestones, the latest first. */
  list: (db: Db, userId: string) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(learnerMilestones)
        .where(eq(learnerMilestones.userId, userId))
        .orderBy(desc(learnerMilestones.earnedAt), learnerMilestones.key),
    ),

  /**
   * Stores the milestones earned just now. A key already stored is left alone (the first date stays), and only the
   * keys that were really new come back, so a second call with the same keys returns nothing.
   */
  record: (db: Db, userId: string, keys: readonly string[], now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      if (keys.length === 0) return [] as string[];
      const rows = await tx
        .insert(learnerMilestones)
        .values([...new Set(keys)].map((key) => ({ userId, key, earnedAt: now })))
        .onConflictDoNothing()
        .returning({ key: learnerMilestones.key });
      return rows.map((row) => row.key);
    }),

  /** Marks milestones as looked at (the "new" mark on Today goes away). */
  markSeen: (db: Db, userId: string, keys: readonly string[], now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      if (keys.length === 0) return;
      await tx
        .update(learnerMilestones)
        .set({ seenAt: now })
        .where(
          and(
            eq(learnerMilestones.userId, userId),
            inArray(learnerMilestones.key, [...keys]),
            isNull(learnerMilestones.seenAt),
          ),
        );
    }),
};
