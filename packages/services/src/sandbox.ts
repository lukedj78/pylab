import { localSandboxInProduction, readSandboxEnv, readTrustedPythonEnv, trustedPythonUrl } from "@pylab/config";
import type { Item } from "@pylab/curriculum";
import type { RunRequest, SandboxRunner } from "@pylab/sandbox";
import {
  createServerRunner,
  createTrustedRunner,
  localProcessClient,
  pythonFunctionClient,
  type TrustedRunner,
  vercelSandboxClient,
} from "@pylab/sandbox/server";
import { countingClient, recordSandboxCreation } from "./sandbox-usage.ts";

const g = globalThis as unknown as {
  __pylabServerRunner?: SandboxRunner;
  __pylabTrustedRunner?: TrustedRunner;
  __pylabDraftRunner?: TrustedRunner;
};

/**
 * The server sandbox (PRD §Sandbox): Vercel Sandbox in Frankfurt with no network, or a local python3 in development
 * and tests (SANDBOX_PROVIDER=local, refused in production). Built on first use from the environment. Every sandbox it
 * creates is counted in the month's total (sandbox-usage.ts), which the admin page checks against the plan's allowance.
 */
export function serverRunner(): SandboxRunner {
  if (!g.__pylabServerRunner) {
    const env = readSandboxEnv();
    g.__pylabServerRunner = createServerRunner({
      client: sandboxClient(env),
      region: "fra1",
      limits: sandboxLimits(env),
    });
  }
  return g.__pylabServerRunner;
}

type SandboxEnv = ReturnType<typeof readSandboxEnv>;

/**
 * The sandbox client, counting every sandbox it creates (practice confirmations, placement, exams, draft checks) in
 * the monthly count against the hosting plan's allowance (#6).
 */
function sandboxClient(env: SandboxEnv) {
  const client =
    env.SANDBOX_PROVIDER === "local"
      ? localProcessClient({ allowInProduction: localSandboxInProduction(env) })
      : vercelSandboxClient(
          env.VERCEL_TEAM_ID && env.VERCEL_PROJECT_ID && env.VERCEL_TOKEN
            ? { teamId: env.VERCEL_TEAM_ID, projectId: env.VERCEL_PROJECT_ID, token: env.VERCEL_TOKEN }
            : undefined,
        );
  return countingClient(client, () => recordSandboxCreation());
}

const sandboxLimits = (env: SandboxEnv) => ({
  timeoutMs: env.SANDBOX_TIMEOUT_MS,
  memoryMb: env.SANDBOX_MEMORY_MB,
  maxOutputBytes: 64 * 1024,
});

/**
 * The checks of a draft (#8), in the sandbox: a draft is code nobody has reviewed yet (an author key writes it), so its
 * programs never run on the trusted runner. Same checks and results as the trusted runner (`createTrustedRunner` over
 * the sandbox's client: Vercel Sandbox in Frankfurt with no network, or the local python3 where the sandbox is local);
 * each program run, example and construct scan starts its own sandbox. Content becomes trusted once a person publishes
 * it, or once every check is green for a practice item from a key.
 */
export function draftCheckRunner(): TrustedRunner {
  if (!g.__pylabDraftRunner) {
    const env = readSandboxEnv();
    g.__pylabDraftRunner = createTrustedRunner({ client: sandboxClient(env), limits: sandboxLimits(env) });
  }
  return g.__pylabDraftRunner;
}

/** For tests: replace (or forget, with undefined) the cached draft runner. */
export function setDraftCheckRunner(runner: TrustedRunner | undefined) {
  g.__pylabDraftRunner = runner;
}

/** For tests: replace (or forget, with undefined) the cached runner. */
export function setServerRunner(runner: SandboxRunner | undefined) {
  g.__pylabServerRunner = runner;
}

/**
 * The trusted runner (#7): runs the code PyLab writes itself (content checks), never a learner's. On Vercel it calls the
 * deployment's own Python function (`api/trusted_python.py`, signed with a key derived from BETTER_AUTH_SECRET and
 * bound to this deployment); elsewhere python3 on the machine. No sandbox is created, so it costs nothing and counts against no one's quota.
 */
export function trustedRunner(): TrustedRunner {
  if (!g.__pylabTrustedRunner) {
    const env = readTrustedPythonEnv();
    const url = trustedPythonUrl(env);
    const client =
      url && env.BETTER_AUTH_SECRET && env.VERCEL_DEPLOYMENT_ID
        ? pythonFunctionClient({
            url,
            secret: env.BETTER_AUTH_SECRET,
            deployment: env.VERCEL_DEPLOYMENT_ID,
            protectionBypass: env.VERCEL_AUTOMATION_BYPASS_SECRET,
          })
        : // Trusted code only: running python3 on the machine is fine under a production build (self-hosting, e2e).
          localProcessClient({ allowInProduction: true });
    g.__pylabTrustedRunner = createTrustedRunner({ client });
  }
  return g.__pylabTrustedRunner;
}

/** For tests: replace (or forget, with undefined) the cached trusted runner. */
export function setTrustedRunner(runner: TrustedRunner | undefined) {
  g.__pylabTrustedRunner = runner;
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
