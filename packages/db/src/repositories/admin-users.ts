import { and, desc, eq, gt, gte, ilike, isNull, lt, max, or, type SQL, sql } from "drizzle-orm";
import type { Db } from "../client.ts";
import { adminAudit, passkey, session, user } from "../schema/auth.ts";

/** One person on the admin Users page (I1): who they are, their role, whether they are suspended, when they were last in. */
export type AdminUserRow = {
  id: string;
  name: string;
  /** Chosen on the profile (K1); null until the person picks one. */
  username: string | null;
  /** One of AVATARS (@pylab/contracts); null reads as the initials. */
  avatar: string | null;
  email: string;
  /** As stored; null reads as user. */
  role: string | null;
  banned: boolean;
  banExpires: Date | null;
  createdAt: Date;
  /** The last time one of their sessions was used (Better Auth refreshes it at most once a day); null if never. */
  lastSeenAt: Date | null;
};

/** The filters of the Users page (J4): everyone, the admins, the authors, the suspended. */
export const ADMIN_USER_FILTERS = ["all", "admin", "author", "suspended"] as const;
export type AdminUserFilter = (typeof ADMIN_USER_FILTERS)[number];

/** What the admin sees of a person's sign-in (J5): passkeys by name, and the sessions still open. Never a token. */
export type AdminUserAccess = {
  passkeys: { count: number; names: string[] };
  openSessions: number;
};

/** A role column holds one role or several ("a,b"): whether `name` is one of them. */
const hasRole = (name: string): SQL =>
  sql`${name} = any(string_to_array(replace(coalesce(${user.role}, 'user'), ' ', ''), ','))`;

/** Suspended now: banned, with no end or an end still ahead (Better Auth lifts an expired ban on the next sign-in). */
const suspendedAt = (now: Date): SQL | undefined =>
  and(eq(user.banned, true), or(isNull(user.banExpires), gt(user.banExpires, now)));

const ROW = {
  id: user.id,
  name: user.name,
  username: user.username,
  avatar: user.avatar,
  email: user.email,
  role: user.role,
  banned: user.banned,
  banExpires: user.banExpires,
  createdAt: user.createdAt,
  lastSeenAt: max(session.updatedAt),
};

const toRow = (r: Omit<AdminUserRow, "banned" | "lastSeenAt"> & { banned: boolean | null; lastSeenAt: unknown }) => ({
  ...r,
  banned: !!r.banned,
  lastSeenAt: r.lastSeenAt ? new Date(r.lastSeenAt as string | Date) : null,
});

/** `%` and `_` typed in the search box are letters, not wildcards. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * The people with an account, for the admin Users page. Not user-owned: Better Auth's tables have no row-level security
 * (migration 0001); the page that calls this checks the permission user:list first.
 */
export const adminUsersRepository = {
  /**
   * How many people are suspended now and were suspended (latest `ban` in the admin record) before `before`: the
   * Overview's "suspended for more than two weeks". A suspension with no line in the record is not counted.
   */
  suspendedBefore: async (db: Db, before: Date, now: Date = new Date()): Promise<number> => {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(user)
      .where(
        and(
          suspendedAt(now),
          sql`not (${hasRole("admin")})`,
          sql`(select max(${adminAudit.at}) from ${adminAudit} where ${adminAudit.action} = 'ban' and ${adminAudit.targetUserId} = ${user.id}) < ${before}`,
        ),
      );
    return row?.n ?? 0;
  },

  /**
   * Newest first, at most `limit`; `search` matches part of the email or the name, without case; `filter` keeps the
   * admins, the authors or the suspended. `total` counts every match, beyond `limit` too.
   */
  list: async (
    db: Db,
    {
      search = "",
      filter = "all",
      limit = 100,
      now = new Date(),
    }: { search?: string; filter?: AdminUserFilter; limit?: number; now?: Date } = {},
  ): Promise<{ rows: AdminUserRow[]; total: number }> => {
    const term = search.trim().slice(0, 100);
    const matches = term
      ? or(ilike(user.email, `%${escapeLike(term)}%`), ilike(user.name, `%${escapeLike(term)}%`))
      : undefined;
    const only =
      filter === "admin"
        ? hasRole("admin")
        : filter === "author"
          ? hasRole("author")
          : filter === "suspended"
            ? suspendedAt(now)
            : undefined;
    const where = and(matches, only);
    const [rows, [count]] = await Promise.all([
      db
        .select(ROW)
        .from(user)
        .leftJoin(session, eq(session.userId, user.id))
        .where(where)
        .groupBy(user.id)
        .orderBy(desc(user.createdAt))
        .limit(limit),
      db.select({ total: sql<number>`count(*)::int` }).from(user).where(where),
    ]);
    return { rows: rows.map(toRow), total: count?.total ?? 0 };
  },

  /** One person, as on the list; null when there is no such account. */
  get: async (db: Db, id: string): Promise<AdminUserRow | null> => {
    const [row] = await db
      .select(ROW)
      .from(user)
      .leftJoin(session, eq(session.userId, user.id))
      .where(eq(user.id, id))
      .groupBy(user.id);
    return row ? toRow(row) : null;
  },

  /** A person's passkeys (their names only) and how many of their sessions are still open at `now`. */
  access: async (db: Db, id: string, now: Date = new Date()): Promise<AdminUserAccess> => {
    const [keys, [open]] = await Promise.all([
      db.select({ name: passkey.name }).from(passkey).where(eq(passkey.userId, id)).orderBy(passkey.createdAt),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(session)
        .where(and(eq(session.userId, id), gt(session.expiresAt, now))),
    ]);
    return {
      passkeys: { count: keys.length, names: keys.flatMap((k) => (k.name ? [k.name] : [])) },
      openSessions: open?.n ?? 0,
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
