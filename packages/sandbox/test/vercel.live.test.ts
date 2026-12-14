// Runs the shared suite against real Vercel Sandbox. Needs VERCEL_OIDC_TOKEN
// (`vercel env pull`) or VERCEL_TEAM_ID, VERCEL_PROJECT_ID and VERCEL_TOKEN.
// `pnpm --filter @pylab/sandbox test:live`
import { describe, expect, it } from "vitest";
import { createServerRunner, sandboxCreateParams } from "../src/server/runner.ts";
import { type VercelCredentials, vercelSandboxClient } from "../src/server/vercel-client.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";
import { securitySuite } from "./support/security-suite.ts";

const live = process.env.SANDBOX_LIVE === "1";
const credentials: VercelCredentials | undefined =
  process.env.VERCEL_TOKEN && process.env.VERCEL_TEAM_ID && process.env.VERCEL_PROJECT_ID
    ? { token: process.env.VERCEL_TOKEN, teamId: process.env.VERCEL_TEAM_ID, projectId: process.env.VERCEL_PROJECT_ID }
    : undefined;

describe.skipIf(!live)("Vercel Sandbox (live)", () => {
  const client = vercelSandboxClient(credentials);
  const runner = createServerRunner({ client });
  securitySuite("vercel", () => runner, {
    server: true,
    timeoutMs: DEFAULT_LIMITS.timeoutMs,
    // The wall clock includes creating the microVM, which alone takes a few seconds; the run itself is still killed
    // at timeoutMs (the test checks status "timeout").
    overheadMs: 10_000,
  });

  it("has no network below Python either (deny-all policy)", async () => {
    const sandbox = await client.create(sandboxCreateParams(DEFAULT_LIMITS));
    try {
      const curl = await sandbox.runCommand({
        cmd: "curl",
        args: ["-sS", "--max-time", "5", "https://example.com"],
        cwd: sandbox.workdir,
        timeoutMs: 10_000,
      });
      expect(curl.exitCode).not.toBe(0);
    } finally {
      await sandbox.stop();
    }
  }, 120_000);
});
