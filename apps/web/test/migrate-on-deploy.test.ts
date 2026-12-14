import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/migrate-on-deploy.mjs", import.meta.url));

/** Runs the pre-build step with only PATH, NODE_ENV and the given variables, as a build would. */
function build(env: Record<string, string>) {
  return spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "production", ...env },
    encoding: "utf8",
    timeout: 30_000,
  });
}

// Each test starts Node (and, in production, the db scripts): seconds on a loaded CI runner, past Vitest's 5 s default.
describe("migrations on deploy", { timeout: 60_000 }, () => {
  it("touches no database outside a Vercel production build", () => {
    const targets: Record<string, string>[] = [{}, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "development" }];
    for (const env of targets) {
      // A database URL that would fail if it were used: the step must not even try it.
      const result = build({ ...env, DATABASE_URL_UNPOOLED: "postgres://owner:x@127.0.0.1:1/pylab" });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("no migration");
    }
  });

  it("stops a production build that lacks either database connection", () => {
    const noOwner = build({ VERCEL_ENV: "production", DATABASE_URL: "postgres://app:x@127.0.0.1:1/pylab" });
    expect(noOwner.status).toBe(1);
    expect(noOwner.stderr).toContain("DATABASE_URL_UNPOOLED not set");
    // Without the app's URL db:status would skip the RLS check and pass: the build must not go on.
    const noApp = build({ VERCEL_ENV: "production", DATABASE_URL_UNPOOLED: "postgres://owner:x@127.0.0.1:1/pylab" });
    expect(noApp.status).toBe(1);
    expect(noApp.stderr).toContain("DATABASE_URL not set");
    expect(noApp.stdout).not.toContain("applying pending migrations");
  });

  it("stops a production build when the migrations cannot be applied", () => {
    // Port 1 refuses the connection: db:migrate fails, so the build must fail and db:status must not run.
    const refused = "postgres://owner:x@127.0.0.1:1/pylab";
    const result = build({ VERCEL_ENV: "production", DATABASE_URL_UNPOOLED: refused, DATABASE_URL: refused });
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("applying pending migrations");
    expect(result.stdout).not.toContain("migrations applied");
    // db:status prints "migrations: N applied, M pending" first: it must not have run.
    expect(result.stdout).not.toMatch(/migrations: \d+ applied/);
  });
});
