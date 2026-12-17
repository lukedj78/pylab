import { and, asc, eq, gte, isNotNull, isNull } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { signupInvite, user } from "../schema/auth.ts";
import { examAttempts } from "../schema/exam.ts";
import { placementAttempts } from "../schema/placement.ts";
import { itemAnswers, lessonProgress } from "../schema/practice.ts";
import { codeSubmissions } from "../schema/submissions.ts";

/** One account, as the measures need it: no name, no email beyond the admin check, nothing a page could show. */
export type MetricsAccount = { id: string; email: string; role: string | null; createdAt: Date };

/** One invite: when it was made and which address used it (null while unused), to leave the admins' own out. */
export type MetricsInvite = { createdAt: Date; usedByEmail: string | null };

/** What one learner did, reduced to the instants the measures count. Read inside that learner's own context. */
export type MetricsFacts = {
  /** The first placement test the learner finished (a retake never moves it); null while none is. */
  placementFinishedAt: Date | null;
  /**
   * Every instant of practice, oldest first: a graded attempt in practice (code run with tests or closed answer) or a
   * lesson finished. The same things the milestones count as a day of practice; placement and exam answers are not
   * practice.
   */
  practiceAt: Date[];
  /** The exams the learner finished, with the band they were for and whether they passed. */
  exams: { band: string; promoted: boolean; finishedAt: Date }[];
};

/**
 * What the admin Measures page (I5) reads. The people and the invites are not user-owned, so one query each; the
 * learner's own tables have row-level security forced (even for the owner role), so they are read one learner at a
 * time inside that learner's context, as the retention job does. The page sums the facts into counts and never keeps
 * them.
 */
export const metricsRepository = {
  /** Every account: the page keeps the learners and sorts them into months. */
  accounts: async (db: Db): Promise<MetricsAccount[]> =>
    db.select({ id: user.id, email: user.email, role: user.role, createdAt: user.createdAt }).from(user),

  /** The invites made since `since`, the revoked ones left out: they were never an invitation. */
  invitesSince: async (db: Db, since: Date): Promise<MetricsInvite[]> =>
    db
      .select({ createdAt: signupInvite.createdAt, usedByEmail: signupInvite.usedByEmail })
      .from(signupInvite)
      .where(and(gte(signupInvite.createdAt, since), isNull(signupInvite.revokedAt))),

  /**
   * One learner's facts, read as that learner (RLS stays on). The exams are those finished since `examsSince`. With
   * `examsOnly` (a learner who registered before the months shown) nothing else is read: they only add their exams.
   */
  facts: (
    db: Db,
    userId: string,
    { examsSince, examsOnly }: { examsSince: Date; examsOnly: boolean },
  ): Promise<MetricsFacts> =>
    withUser(db, userId, async (tx) => {
      const exams = await tx
        .select({ band: examAttempts.band, promoted: examAttempts.promoted, finishedAt: examAttempts.finishedAt })
        .from(examAttempts)
        .where(
          and(
            eq(examAttempts.userId, userId),
            // The level metrics are the Python ladder's: the AI track's exam earns no band (#20).
            eq(examAttempts.track, "python"),
            isNotNull(examAttempts.finishedAt),
            gte(examAttempts.finishedAt, examsSince),
          ),
        );
      const finished = exams.flatMap((row) =>
        row.finishedAt ? [{ band: row.band, promoted: row.promoted === true, finishedAt: row.finishedAt }] : [],
      );
      if (examsOnly) return { placementFinishedAt: null, practiceAt: [], exams: finished };
      const [placement] = await tx
        .select({ finishedAt: placementAttempts.finishedAt })
        .from(placementAttempts)
        .where(and(eq(placementAttempts.userId, userId), isNotNull(placementAttempts.finishedAt)))
        .orderBy(asc(placementAttempts.finishedAt))
        .limit(1);
      const code = await tx
        .select({ at: codeSubmissions.createdAt })
        .from(codeSubmissions)
        .where(and(eq(codeSubmissions.userId, userId), eq(codeSubmissions.context, "practice")));
      const closed = await tx
        .select({ at: itemAnswers.createdAt })
        .from(itemAnswers)
        .where(and(eq(itemAnswers.userId, userId), eq(itemAnswers.context, "practice")));
      const lessons = await tx
        .select({ at: lessonProgress.completedAt })
        .from(lessonProgress)
        .where(and(eq(lessonProgress.userId, userId), isNotNull(lessonProgress.completedAt)));
      return {
        placementFinishedAt: placement?.finishedAt ?? null,
        practiceAt: [...code, ...closed, ...lessons]
          .flatMap((row) => (row.at ? [row.at] : []))
          .sort((a, b) => a.getTime() - b.getTime()),
        exams: finished,
      };
    }),
};
