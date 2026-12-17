import { describe, expect, it } from "vitest";
import { testDatabase } from "./db.ts";

const USER_OWNED = [
  "ai_project_calls",
  "billing_events",
  "code_submissions",
  "daily_usage",
  "exam_attempts",
  "exam_responses",
  "exam_rubric_runs",
  "item_answers",
  "learner_milestones",
  "lesson_progress",
  "placement_attempts",
  "placement_responses",
  "review_cards",
  "review_logs",
  "subscriptions",
  "track_progress",
  "user_profiles",
];

/**
 * No row-level security: Better Auth's tables, its rate limiter and the sign-up invites (read outside any user context),
 * the admin record, the AI spend ledger and the monthly sandbox count (no user id, no content; the ledger is
 * append-only for the application role), and the curriculum (no user id; read-only for the application role, which
 * has no privilege on content_keys: content.test.ts; its row-level security, not forced, binds only content_author:
 * author.test.ts) and the author API keys.
 */
const UNOWNED = [
  "account",
  "admin_audit",
  "ai_usage",
  "app_settings",
  "author_keys",
  "content_check_runs",
  "content_entries",
  "content_keys",
  "content_releases",
  "passkey",
  "rate_limit",
  "sandbox_usage",
  "session",
  "signup_invite",
  "user",
  "verification",
];

describe("migrations", () => {
  it("apply on an empty database and create every table", async () => {
    const { pg } = await testDatabase();
    const { rows } = await pg.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' order by c.relname`,
    );
    expect(rows.map((r) => r.relname)).toEqual([...USER_OWNED, ...UNOWNED].sort());
  });

  it("runs as a role that does not bypass row-level security", async () => {
    const { pg } = await testDatabase();
    const { rows } = await pg.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      "select rolsuper, rolbypassrls from pg_roles where rolname = current_user",
    );
    expect(rows).toEqual([{ rolsuper: false, rolbypassrls: false }]);
  });

  it("every user-owned table has forced row-level security; only Better Auth's tables, the ledgers and the curriculum have none", async () => {
    const { pg } = await testDatabase();
    const { rows } = await pg.query<{ relname: string; secured: boolean }>(
      `select c.relname, (c.relrowsecurity and c.relforcerowsecurity) as secured
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' order by c.relname`,
    );
    expect(rows.filter((r) => r.secured).map((r) => r.relname)).toEqual(USER_OWNED);
    expect(rows.filter((r) => !r.secured).map((r) => r.relname)).toEqual(UNOWNED);
  });

  it("has no column for audio or binary data anywhere (voice is out of the MVP)", async () => {
    const { pg } = await testDatabase();
    const { rows } = await pg.query(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' and (column_name like '%audio%' or data_type = 'bytea')`,
    );
    expect(rows).toEqual([]);
  });

  it("lets the application role only add and read the admin record and the AI ledger", async () => {
    const { pg } = await testDatabase();
    await pg.query("insert into ai_usage (task, provider, model) values ('chat', 'anthropic', 'claude-haiku-5-5')");
    await expect(pg.query("update ai_usage set model = 'x'")).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from ai_usage")).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from admin_audit")).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from signup_invite")).rejects.toThrow(/permission denied/);
  });
});
