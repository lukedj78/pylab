// Runs the shared suite against real Vercel Sandbox. Needs VERCEL_OIDC_TOKEN
// (`vercel env pull`) or VERCEL_TEAM_ID, VERCEL_PROJECT_ID and VERCEL_TOKEN.
// `pnpm --filter @pylab/sandbox test:live`
import { describe, expect, it } from "vitest";
import { createServerRunner, sandboxCreateParams } from "../src/server/runner.ts";
import { type VercelCredentials, vercelSandboxClient } from "../src/server/vercel-client.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";
import { concurrencySuite } from "./support/concurrency-suite.ts";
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
  concurrencySuite("vercel", () => runner, { timeoutMs: DEFAULT_LIMITS.timeoutMs, overheadMs: 10_000 });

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

  // The AI exam's final project (#20): the VM reaches PyLab's host and no other, below Python too.
  it("with an AI gateway reaches PyLab's host only", async () => {
    const gateway = { url: "https://pylab.ldglab.dev/api/ai-project/complete", token: "live-test" };
    const sandbox = await client.create(sandboxCreateParams(DEFAULT_LIMITS, { aiGateway: gateway }));
    const curl = (url: string) =>
      sandbox.runCommand({
        cmd: "curl",
        args: ["-sS", "-o", "/dev/null", "--max-time", "8", url],
        cwd: sandbox.workdir,
        timeoutMs: 15_000,
      });
    try {
      expect((await curl("https://example.com")).exitCode).not.toBe(0);
      expect((await curl("https://pylab.ldglab.dev/api/health")).exitCode).toBe(0);
    } finally {
      await sandbox.stop();
    }
  }, 120_000);

  // The effective limits, measured on the real microVM (printed so the CI job summary can show them).
  it("enforces the documented limits: about 5 s of time and 128 MB of memory", async () => {
    const runner = createServerRunner({ client });
    const [loop, small, big] = await Promise.all([
      runner.run({ code: "while True:\n    pass" }),
      runner.run({ code: "data = bytearray(64 * 1024 * 1024)\nprint('allocated 64 MB')" }),
      runner.run({ code: "data = bytearray(200 * 1024 * 1024)" }),
    ]);
    expect(loop.status).toBe("timeout");
    expect(small.status).toBe("ok");
    expect(small.stdout).toBe("allocated 64 MB\n");
    expect(big.status).toBe("memory");
    console.log(
      `LIVE-LIMITS timeout=${DEFAULT_LIMITS.timeoutMs}ms (loop stopped after ${Math.round(loop.durationMs)} ms including the microVM), ` +
        `memory=${DEFAULT_LIMITS.memoryMb}MB (64 MB allocation ok, 200 MB stopped as "memory")`,
    );
    // Wall time = microVM start + writeFiles + the 5 s run (three sandboxes start together); much longer means the limit is not applied.
    expect(loop.durationMs).toBeGreaterThanOrEqual(DEFAULT_LIMITS.timeoutMs - 500);
    expect(loop.durationMs).toBeLessThan(DEFAULT_LIMITS.timeoutMs + 20_000);
  }, 120_000);
});
