import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../client.ts";
import { user } from "../schema/auth.ts";
import { authorKeys } from "../schema/content.ts";

/** One key as the admin sees it: never the token or its hash. */
export type AuthorKeyRow = {
  id: string;
  name: string;
  prefix: string;
  createdAt: Date;
  createdBy: { id: string; name: string } | null;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
};

/**
 * The author API keys (#8, migration 0018). The token itself is never stored: the service hashes it and looks the hash
 * up on every request, so a revoked key stops at once.
 */
export const authorKeyRepository = {
  async create(db: Db, input: { name: string; tokenHash: string; prefix: string; createdBy: string }): Promise<string> {
    const [row] = await db.insert(authorKeys).values(input).returning({ id: authorKeys.id });
    if (!row) throw new Error("author key not created");
    return row.id;
  },

  /** Every key, active ones first, newest first. */
  async list(db: Db): Promise<AuthorKeyRow[]> {
    const rows = await db
      .select({
        id: authorKeys.id,
        name: authorKeys.name,
        prefix: authorKeys.prefix,
        createdAt: authorKeys.createdAt,
        lastUsedAt: authorKeys.lastUsedAt,
        revokedAt: authorKeys.revokedAt,
        creatorId: user.id,
        creatorName: user.name,
      })
      .from(authorKeys)
      .leftJoin(user, eq(user.id, authorKeys.createdBy))
      .orderBy(desc(authorKeys.createdAt));
    return rows
      .map(({ creatorId, creatorName, ...row }) => ({
        ...row,
        createdBy: creatorId ? { id: creatorId, name: creatorName ?? "" } : null,
      }))
      .sort((a, b) => Number(a.revokedAt !== null) - Number(b.revokedAt !== null));
  },

  /** Revokes an active key. False when there is no such key or it was already revoked. */
  async revoke(db: Db, id: string, revokedBy: string): Promise<{ name: string } | null> {
    const [row] = await db
      .update(authorKeys)
      .set({ revokedAt: new Date(), revokedBy })
      .where(and(eq(authorKeys.id, id), isNull(authorKeys.revokedAt)))
      .returning({ name: authorKeys.name });
    return row ?? null;
  },

  /** Whether a key is still active: asked again just before a key's check publishes. */
  async isActive(db: Db, id: string): Promise<boolean> {
    const [row] = await db
      .select({ id: authorKeys.id })
      .from(authorKeys)
      .where(and(eq(authorKeys.id, id), isNull(authorKeys.revokedAt)));
    return row !== undefined;
  },

  /** The active key with this token hash, noting its use; null for an unknown or revoked one. */
  async useActive(db: Db, tokenHash: string): Promise<{ id: string; name: string } | null> {
    const [row] = await db
      .update(authorKeys)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(authorKeys.tokenHash, tokenHash), isNull(authorKeys.revokedAt)))
      .returning({ id: authorKeys.id, name: authorKeys.name });
    return row ?? null;
  },
};
