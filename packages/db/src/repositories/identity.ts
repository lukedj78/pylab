import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import { user } from "../schema/auth.ts";

/** Who a person is in the app (boards K1 to K3): the display name, the username and the avatar, with the sign-in address. */
export type IdentityRow = {
  userId: string;
  name: string;
  email: string;
  /** Null for an account made before the profile existed, until the person picks one. */
  username: string | null;
  /** One of AVATARS (@pylab/contracts), or null for the initials. */
  avatar: string | null;
  /** When "Your profile" (K1) was finished or skipped; null while the step is still to show. */
  profileCompletedAt: Date | null;
};

export type IdentityPatch = {
  name: string;
  username: string | null;
  avatar: string | null;
  /** True for the first save or the skip: the step is done and never shown again. */
  complete?: boolean;
};

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  ((error as { code?: string }).code === "23505" || (error as { cause?: { code?: string } }).cause?.code === "23505");

/**
 * The profile columns of the `user` table. Like the other Better Auth tables it has no row-level security (Better
 * Auth's adapter reads it outside any user context): every call here is scoped by the user id from the session.
 */
export const identityRepository = {
  get: async (db: Db, userId: string): Promise<IdentityRow | null> => {
    if (!userId) throw new Error("identity.get: userId is required");
    const [row] = await db
      .select({
        userId: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        avatar: user.avatar,
        profileCompletedAt: user.profileCompletedAt,
      })
      .from(user)
      .where(eq(user.id, userId));
    return row ?? null;
  },

  /** Which of these usernames are taken by someone other than `exceptUserId`, whatever the letter case. */
  taken: async (db: Db, usernames: readonly string[], exceptUserId?: string): Promise<Set<string>> => {
    if (usernames.length === 0) return new Set();
    const lowered = usernames.map((name) => name.toLowerCase());
    const rows = await db
      .select({ username: user.username })
      .from(user)
      .where(and(inArray(sql`lower(${user.username})`, lowered), exceptUserId ? ne(user.id, exceptUserId) : undefined));
    return new Set(rows.flatMap((row) => (row.username ? [row.username.toLowerCase()] : [])));
  },

  /**
   * Saves the three fields. "taken" when another account already has the username (the unique index decides, so two
   * people saving the same name at once cannot both win); "missing" when the account is gone.
   */
  save: async (db: Db, userId: string, patch: IdentityPatch): Promise<"saved" | "taken" | "missing"> => {
    if (!userId) throw new Error("identity.save: userId is required");
    try {
      const rows = await db
        .update(user)
        .set({
          name: patch.name,
          username: patch.username,
          avatar: patch.avatar,
          updatedAt: new Date(),
          ...(patch.complete ? { profileCompletedAt: sql`coalesce(${user.profileCompletedAt}, now())` } : {}),
        })
        .where(eq(user.id, userId))
        .returning({ id: user.id });
      return rows.length === 1 ? "saved" : "missing";
    } catch (error) {
      if (isUniqueViolation(error)) return "taken";
      throw error;
    }
  },
};
