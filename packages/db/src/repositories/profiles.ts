import type { Band, LearningPath } from "@pylab/contracts";
import { eq } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { userProfiles } from "../schema/profiles.ts";

export type ProfileRow = typeof userProfiles.$inferSelect;

/** What a person (or the placement result) may change on a profile; the owner always comes from the session. */
export type ProfilePatch = Partial<{
  overallBand: Band | null;
  currentPath: LearningPath | null;
  earnedBand: Band | null;
  preferredSessionMinutes: number;
}>;

export const profileRepository = {
  /** The user's profile, or null when it was never created. */
  get: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1);
      return row ?? null;
    }),

  /** Creates the profile or changes the given fields of it. */
  upsert: (db: Db, userId: string, patch: ProfilePatch) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .insert(userProfiles)
        .values({ ...patch, userId })
        .onConflictDoUpdate({ target: userProfiles.userId, set: { ...patch, updatedAt: new Date() } })
        .returning();
      if (!row) throw new Error("profile upsert returned no row");
      return row;
    }),
};
