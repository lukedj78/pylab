import { and, eq, isNull } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { type BranchTrack, trackProgress } from "../schema/tracks.ts";

export type TrackProgressRow = typeof trackProgress.$inferSelect;

/** The learner's moments on a branch track (#13): the opening screen seen, the track first opened. */
export const trackProgressRepository = {
  get: (db: Db, userId: string, track: BranchTrack) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(trackProgress)
        .where(and(eq(trackProgress.userId, userId), eq(trackProgress.track, track)));
      return row ?? null;
    }),

  /** Stores that the opening screen was shown; the first time stays. True only for the call that stored it. */
  markIntroSeen: (db: Db, userId: string, track: BranchTrack, now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      await tx.insert(trackProgress).values({ userId, track }).onConflictDoNothing();
      const rows = await tx
        .update(trackProgress)
        .set({ introSeenAt: now })
        .where(and(eq(trackProgress.userId, userId), eq(trackProgress.track, track), isNull(trackProgress.introSeenAt)))
        .returning({ track: trackProgress.track });
      return rows.length > 0;
    }),

  /**
   * Stores that the learner opened the track; the first time stays. True only for the call that stored it, so two
   * requests at once fire `track_opened` once.
   */
  markOpened: (db: Db, userId: string, track: BranchTrack, now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      await tx.insert(trackProgress).values({ userId, track }).onConflictDoNothing();
      const rows = await tx
        .update(trackProgress)
        .set({ openedAt: now })
        .where(and(eq(trackProgress.userId, userId), eq(trackProgress.track, track), isNull(trackProgress.openedAt)))
        .returning({ track: trackProgress.track });
      return rows.length > 0;
    }),
};
