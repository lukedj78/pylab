import type { RunResult, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { describe, expect, it } from "vitest";
import { checkServerSandbox } from "../src/index.ts";

describe("checkServerSandbox", () => {
  it("passes on a runner that isolates code the way production does", async () => {
    const report = await checkServerSandbox(createServerRunner({ client: localProcessClient() }));
    const failed = report.checks.filter((c) => !c.ok);
    // RLIMIT_AS is enforced on Linux only; a Mac cannot cap memory locally (the live suite checks it on Vercel).
    const expected = process.platform === "linux" ? [] : ["memory limit stops a huge allocation"];
    expect(failed.map((c) => c.name)).toEqual(expected);
    expect(report.runner).toBe("local");
    expect(report.checks).toHaveLength(5);
  }, 60_000);

  it("fails, naming the check, when the sandbox lets everything through", async () => {
    const lax: SandboxRunner = {
      kind: "vercel",
      dispose: async () => {},
      run: async () => ({ status: "ok", allPassed: true, tests: [], error: null }) as unknown as RunResult,
    };
    const report = await checkServerSandbox(lax);
    expect(report.ok).toBe(false);
    expect(report.runner).toBe("vercel");
    expect(report.checks.filter((c) => c.ok).map((c) => c.name)).toEqual([]);
  });

  it("reports a runner that throws as a failure without leaking its message", async () => {
    const down: SandboxRunner = {
      kind: "vercel",
      dispose: async () => {},
      run: async () => {
        throw new Error("secret token abc");
      },
    };
    const report = await checkServerSandbox(down);
    expect(report.ok).toBe(false);
    expect(JSON.stringify(report)).not.toContain("secret token");
  });
});
