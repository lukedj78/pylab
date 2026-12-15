// Read-only pre-deploy check: `pnpm --filter @pylab/db db:status`. Changes nothing.
//   1. Migrations: which files in migrations/ the database behind DATABASE_URL_UNPOOLED (the owner) has not applied
//      yet, read from drizzle's own ledger (drizzle.__drizzle_migrations).
//   2. The application role: withUser runs every query on user-owned data as app_rls (SET LOCAL ROLE). DATABASE_URL
//      may log in as the owner (the Neon integration on Vercel manages it) or as app_user, but it must be able to
//      switch to app_rls (migration 0001), and app_rls must be NOSUPERUSER NOBYPASSRLS, or row-level security fails.
//   3. Content keys (warning only): DATABASE_URL may switch to content_reader (migration 0012), as grading will.
// Exit code 0 when both are fine, 1 when a migration is pending or DATABASE_URL bypasses RLS, 2 when it cannot connect.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { verifiedSsl } from "./ssl.ts";

type Journal = { entries: { idx: number; when: number; tag: string }[] };

export type MigrationStatus = { applied: string[]; pending: string[] };

/** Which journal entries are applied, given the newest `created_at` in drizzle's ledger (drizzle compares the same). */
export function migrationStatus(journal: Journal, lastAppliedAt: number | null): MigrationStatus {
  const applied: string[] = [];
  const pending: string[] = [];
  for (const entry of [...journal.entries].sort((a, b) => a.idx - b.idx)) {
    if (lastAppliedAt !== null && entry.when <= lastAppliedAt) applied.push(entry.tag);
    else pending.push(entry.tag);
  }
  return { applied, pending };
}

export type RoleCheck = { user: string; superuser: boolean; bypassRls: boolean };

/** True when the role keeps row-level security on: what DATABASE_URL must log in as. */
export function roleKeepsRls(role: RoleCheck): boolean {
  return !role.superuser && !role.bypassRls;
}

function readJournal(): Journal {
  const path = fileURLToPath(new URL("../migrations/meta/_journal.json", import.meta.url));
  return JSON.parse(readFileSync(path, "utf8")) as Journal;
}

async function lastApplied(url: string): Promise<number | null> {
  const client = new pg.Client({ connectionString: verifiedSsl(url) });
  await client.connect();
  try {
    const exists = await client.query<{ present: boolean }>(
      "select to_regclass('drizzle.__drizzle_migrations') is not null as present",
    );
    if (!exists.rows[0]?.present) return null;
    const result = await client.query<{ last: string | null }>(
      "select max(created_at)::text as last from drizzle.__drizzle_migrations",
    );
    const last = result.rows[0]?.last;
    return last ? Number(last) : null;
  } finally {
    await client.end();
  }
}

class CannotSwitchRole extends Error {}

/** The role withUser runs as: logs in with `url`, then switches to app_rls as withUser does, and rolls back. */
async function role(url: string): Promise<RoleCheck & { login: string }> {
  const client = new pg.Client({ connectionString: verifiedSsl(url) });
  await client.connect();
  try {
    await client.query("begin");
    const login = await client.query<{ user: string }>("select current_user as user");
    await client.query("set local role app_rls").catch((error: unknown) => {
      throw new CannotSwitchRole(error instanceof Error ? error.message : String(error));
    });
    const result = await client.query<{ user: string; superuser: boolean; bypass: boolean }>(
      "select current_user as user, rolsuper as superuser, rolbypassrls as bypass from pg_roles where rolname = current_user",
    );
    const row = result.rows[0];
    if (!row) throw new Error("current role not found");
    return { login: login.rows[0]?.user ?? "?", user: row.user, superuser: row.superuser, bypassRls: row.bypass };
  } finally {
    await client.query("rollback").catch(() => {});
    await client.end();
  }
}

/** Whether a login may switch to content_reader (migration 0012), as withContentKeys does; rolled back. */
async function canReadContentKeys(url: string): Promise<boolean> {
  const client = new pg.Client({ connectionString: verifiedSsl(url) });
  await client.connect();
  try {
    await client.query("begin");
    return await client.query("set local role content_reader").then(
      () => true,
      () => false,
    );
  } finally {
    await client.query("rollback").catch(() => {});
    await client.end();
  }
}

type Log = Pick<Console, "log" | "error">;

/** The whole check, as `db:status` runs it: 0 fine, 1 a migration pending or RLS bypassed, 2 cannot connect. */
export async function main(env: Record<string, string | undefined> = process.env, log: Log = console): Promise<number> {
  const ownerUrl = env.DATABASE_URL_UNPOOLED;
  const appUrl = env.DATABASE_URL;
  if (!ownerUrl && !appUrl) {
    log.error("Set DATABASE_URL_UNPOOLED (owner) and DATABASE_URL (app_user), e.g. from `vercel env pull`.");
    return 2;
  }
  let failed = false;
  try {
    if (ownerUrl) {
      const status = migrationStatus(readJournal(), await lastApplied(ownerUrl));
      log.log(`migrations: ${status.applied.length} applied, ${status.pending.length} pending`);
      for (const tag of status.pending) log.log(`  pending  ${tag}`);
      if (status.pending.length > 0) {
        log.log("  → run `pnpm --filter @pylab/db db:migrate` (additive only) before promoting the deploy");
        failed = true;
      }
    } else {
      log.log("migrations: skipped (DATABASE_URL_UNPOOLED not set)");
    }
    if (appUrl) {
      try {
        const check = await role(appUrl);
        const ok = roleKeepsRls(check);
        log.log(
          `DATABASE_URL role: logs in as ${check.login}, withUser runs as ${check.user} (superuser ${check.superuser}, bypassrls ${check.bypassRls}) ${ok ? "ok" : "NOT OK: row-level security is bypassed"}`,
        );
        if (!ok) failed = true;
        // A warning for now: nothing grades from the database yet (issue #207 switches it on).
        const keys = await canReadContentKeys(appUrl);
        log.log(
          `DATABASE_URL content keys: ${keys ? "ok, can switch to content_reader" : "WARNING: cannot switch to content_reader; apply migration 0012, and run scripts/create-app-login.sql again for app_user"}`,
        );
      } catch (error) {
        if (!(error instanceof CannotSwitchRole)) throw error;
        log.log(`DATABASE_URL role: NOT OK: cannot switch to app_rls (${error.message}); apply migration 0001`);
        failed = true;
      }
    } else {
      log.log("DATABASE_URL: skipped (not set)");
    }
  } catch (error) {
    log.error("cannot reach the database:", error instanceof Error ? error.message : error);
    return 2;
  }
  return failed ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main();
}
