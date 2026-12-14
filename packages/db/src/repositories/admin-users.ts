import { and, desc, eq, gte, ilike, lt, max, or, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import { session, user } from "../schema/auth.ts";

/** One person on the admin Users page (I1): who they are, their role, whether they are suspended, when they were last in. */
export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  /** As stored; null reads as user. */
  role: string | null;
  banned: boolean;
  banExpires: Date | null;
  createdAt: Date;
  /** The last time one of their sessions was used (Better Auth refreshes it at most once a day); null if never. */
  lastSeenAt: Date | null;
};

/** `%` and `_` typed in the search box are letters, not wildcards. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * The people with an account, for the admin Users page. Not user-owned: Better Auth's tables have no row-level security
 * (migration 0001); the page that calls this checks the permission user:list first.
 */
export const adminUsersRepository = {
  /** Newest first, at most `limit`; `search` matches part of the email or the name, without case. */
  list: async (
    db: Db,
    { search = "", limit = 100 }: { search?: string; limit?: number } = {},
  ): Promise<{ rows: AdminUserRow[]; total: number }> => {
    const term = search.trim().slice(0, 100);
    const where = term
      ? or(ilike(user.email, `%${escapeLike(term)}%`), ilike(user.name, `%${escapeLike(term)}%`))
      : undefined;
    const [rows, [count]] = await Promise.all([
      db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          banned: user.banned,
          banExpires: user.banExpires,
          createdAt: user.createdAt,
          lastSeenAt: max(session.updatedAt),
        })
        .from(user)
        .leftJoin(session, eq(session.userId, user.id))
        .where(where)
        .groupBy(user.id)
        .orderBy(desc(user.createdAt))
        .limit(limit),
      db.select({ total: sql<number>`count(*)::int` }).from(user).where(where),
    ]);
    return {
      rows: rows.map((r) => ({ ...r, banned: !!r.banned, lastSeenAt: r.lastSeenAt ? new Date(r.lastSeenAt) : null })),
      total: count?.total ?? 0,
    };
  },

  /** How many people used a session between `from` (included) and `to` (excluded): the "active users" of a period. */
  activeCount: async (db: Db, { from, to }: { from: Date; to: Date }): Promise<number> => {
    const [row] = await db
      .select({ n: sql<number>`count(distinct ${session.userId})::int` })
      .from(session)
      .where(and(gte(session.updatedAt, from), lt(session.updatedAt, to)));
    return row?.n ?? 0;
  },
};
