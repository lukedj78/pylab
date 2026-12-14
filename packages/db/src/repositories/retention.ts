import { and, eq, isNotNull, lt } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { user } from "../schema/auth.ts";
import { codeSubmissions } from "../schema/submissions.ts";

export type PurgeResult = { code: number };

/**
 * The learner's code is personal data with a limited retention (DATA_RETENTION_DAYS). Submissions older than the
 * cutoff lose their code; the outcome (which tests passed, the time, the kind of error) stays for the learner model.
 */
export const retentionRepository = {
  /** One user's code older than `olderThanDays` days. */
  purgeForUser: async (db: Db, userId: string, olderThanDays: number, now: Date = new Date()): Promise<PurgeResult> => {
    const cutoff = cutoffOf(olderThanDays, now);
    return withUser(db, userId, async (tx) => {
      const cleared = await tx
        .update(codeSubmissions)
        .set({ code: null })
        .where(
          and(
            eq(codeSubmissions.userId, userId),
            lt(codeSubmissions.createdAt, cutoff),
            isNotNull(codeSubmissions.code),
          ),
        )
        .returning({ id: codeSubmissions.id });
      return { code: cleared.length };
    });
  },

  /**
   * Every user's code older than `olderThanDays` days, one user at a time inside that user's context (row-level
   * security stays on). For the daily job.
   */
  purge: async (db: Db, olderThanDays: number, now: Date = new Date()): Promise<PurgeResult> => {
    cutoffOf(olderThanDays, now); // validates the argument even when there are no users
    const total: PurgeResult = { code: 0 };
    const users = await db.select({ id: user.id }).from(user);
    for (const { id } of users) {
      total.code += (await retentionRepository.purgeForUser(db, id, olderThanDays, now)).code;
    }
    return total;
  },
};

function cutoffOf(olderThanDays: number, now: Date): Date {
  if (!Number.isInteger(olderThanDays) || olderThanDays < 0) {
    throw new Error("olderThanDays must be a non-negative integer");
  }
  return new Date(now.getTime() - olderThanDays * 86_400_000);
}
