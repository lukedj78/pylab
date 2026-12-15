import { localSandboxInProduction, readSandboxEnv } from "@pylab/config";
import type { Item } from "@pylab/curriculum";
import type { RunRequest, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, localProcessClient, vercelSandboxClient } from "@pylab/sandbox/server";
import { countingRunner, recordSandboxCreation } from "./sandbox-usage.ts";

const g = globalThis as unknown as { __pylabServerRunner?: SandboxRunner };

/**
 * The server sandbox (PRD §Sandbox): Vercel Sandbox in Frankfurt with no network, or a local python3 in development
 * and tests (SANDBOX_PROVIDER=local, refused in production). Built on first use from the environment. Every sandbox it
 * creates is counted in the month's total (sandbox-usage.ts), which the admin page checks against the plan's allowance.
 */
export function serverRunner(): SandboxRunner {
  if (!g.__pylabServerRunner) {
    const env = readSandboxEnv();
    const client =
      env.SANDBOX_PROVIDER === "local"
        ? localProcessClient({ allowInProduction: localSandboxInProduction(env) })
        : vercelSandboxClient(
            env.VERCEL_TEAM_ID && env.VERCEL_PROJECT_ID && env.VERCEL_TOKEN
              ? { teamId: env.VERCEL_TEAM_ID, projectId: env.VERCEL_PROJECT_ID, token: env.VERCEL_TOKEN }
              : undefined,
          );
    g.__pylabServerRunner = countingRunner(
      createServerRunner({
        client,
        region: "fra1",
        limits: { timeoutMs: env.SANDBOX_TIMEOUT_MS, memoryMb: env.SANDBOX_MEMORY_MB, maxOutputBytes: 64 * 1024 },
      }),
      () => recordSandboxCreation(),
    );
  }
  return g.__pylabServerRunner;
}

/** For tests: replace (or forget, with undefined) the cached runner. */
export function setServerRunner(runner: SandboxRunner | undefined) {
  g.__pylabServerRunner = runner;
}

type CodeItem = Exclude<Item, { kind: "multiple_choice" | "predict_output" }>;

/**
 * How the sandbox grades a code item: every test (hidden ones included) as an output case, whose expected output never
 * enters Python, the constructs the code must use (`requires`, e.g. `open` in a file exercise) and the simulated
 * model's recorded responses for an AI exercise (`ai`, #231). Same request in
 * practice, placement, exams and the author console.
 */
export function gradingRequest(item: CodeItem, code: string): RunRequest {
  return {
    code,
    cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
    ...(item.kind === "code_exercise" && item.requires?.length ? { requires: [...item.requires] } : {}),
    ...(item.ai?.length ? { ai: [...item.ai] } : {}),
  };
}
