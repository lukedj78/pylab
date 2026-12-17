import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "../client.ts";
import { adminAudit, user } from "../schema/auth.ts";

export type AdminAuditAction =
  | "set-role"
  | "ban"
  | "unban"
  | "revoke-sessions"
  | "impersonate"
  | "stop-impersonating"
  | "invite-create"
  | "invite-revoke"
  | "set-ai-cost-threshold"
  | "set-ai-project-cap"
  /** An admin resumed the assessment of a learner's final project (#166). */
  | "exam-reassess"
  /** The author console and the author API (#8): keys, drafts, checks, publishes. */
  | "author-key-create"
  | "author-key-revoke"
  | "content-draft-save"
  | "content-draft-delete"
  | "content-draft-refused"
  | "content-read"
  | "content-check"
  | "content-publish";

export type NewAdminAuditRow = {
  action: AdminAuditAction;
  actorUserId: string | null;
  targetUserId: string | null;
  detail?: Record<string, string | number | null>;
};

/** One line of the admin record, with the names as they are now (null once an account is deleted). */
export type AdminAuditEntry = {
  id: string;
  at: Date;
  action: string;
  actor: { id: string; name: string; email: string } | null;
  target: { id: string; name: string; email: string } | null;
  detail: Record<string, string | number | null> | null;
};

const actor = alias(user, "actor");
const target = alias(user, "target");

/**
 * What the admins did (migration 0001). Not user-owned: written by Better Auth's hooks (packages/auth) and read by the
 * admin Users page, outside `withUser`. The application role may only insert and select.
 */
export const adminAuditRepository = {
  record: async (db: Db, row: NewAdminAuditRow) => {
    await db.insert(adminAudit).values({ ...row, detail: row.detail ?? null });
  },

  /** The latest actions, newest first. */
  recent: async (db: Db, limit = 20): Promise<AdminAuditEntry[]> => {
    const rows = await db
      .select({
        id: adminAudit.id,
        at: adminAudit.at,
        action: adminAudit.action,
        detail: adminAudit.detail,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        targetId: target.id,
        targetName: target.name,
        targetEmail: target.email,
      })
      .from(adminAudit)
      .leftJoin(actor, eq(actor.id, adminAudit.actorUserId))
      .leftJoin(target, eq(target.id, adminAudit.targetUserId))
      .orderBy(desc(adminAudit.at))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      at: r.at,
      action: r.action,
      detail: r.detail ?? null,
      actor: r.actorId ? { id: r.actorId, name: r.actorName ?? "", email: r.actorEmail ?? "" } : null,
      target: r.targetId ? { id: r.targetId, name: r.targetName ?? "", email: r.targetEmail ?? "" } : null,
    }));
  },
};
