// Runs before `next build` (the "build" script). On a Vercel production build only, it brings the production database
// up to date first: applies @pylab/db's pending migrations as the owner (DATABASE_URL_UNPOOLED; they are additive
// only), then runs the read-only `db:status` check (0 pending, app_rls keeps row-level security). If either fails, the
// build fails: Vercel does not promote the deploy and the previous one keeps serving. Anywhere else (a local build, CI,
// the e2e tests, a preview) it does nothing.
//
// The step is part of the cached turbo task `@pylab/web#build`: a cache hit (same hash, so the same migrations and
// VERCEL_ENV=production) replays a build that already ran it, and skips it. Only a database restored to an older state
// between two such builds would then miss migrations; `db:status` by hand catches it.
//
// Why: on 14 December 2026 code reading the tables of migrations 0002–0006 went live on a database that lacked them,
// and every signed-in page failed until the migrations were applied by hand.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Runs one of @pylab/db's scripts (the same files as `db:migrate` and `db:status`); returns its exit code. */
function runDbScript(file) {
  const path = fileURLToPath(new URL(`../../../packages/db/src/${file}`, import.meta.url));
  const result = spawnSync(process.execPath, ["--experimental-strip-types", path], { stdio: "inherit" });
  return result.status ?? 1;
}

const target = process.env.VERCEL_ENV;
if (target !== "production") {
  console.log(`[migrate] not a Vercel production build (VERCEL_ENV=${target ?? "unset"}): no migration`);
} else if (!process.env.DATABASE_URL_UNPOOLED || !process.env.DATABASE_URL) {
  // Both are needed: the owner applies the migrations, and db:status checks the app's own connection keeps RLS (it
  // would skip that check, and pass, without DATABASE_URL).
  const missing = ["DATABASE_URL_UNPOOLED", "DATABASE_URL"].filter((name) => !process.env[name]).join(" and ");
  console.error(`[migrate] ${missing} not set for Production: cannot migrate and check the database, build stopped`);
  process.exitCode = 1;
} else {
  console.log("[migrate] Vercel production build: applying pending migrations, then checking the database");
  process.exitCode = runDbScript("migrate.ts") || runDbScript("status.ts");
}
