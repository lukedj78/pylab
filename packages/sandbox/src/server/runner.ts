import { buildHarnessConfig, emptyResult, newNonce, normalizeRequest, parseHarnessOutput } from "../core.ts";
import { HARNESS_SOURCE, PYLAB_AI_SOURCE } from "../harness/source.ts";
import {
  type AiGateway,
  DEFAULT_LIMITS,
  type RunOptions,
  type RunRequest,
  type RunResult,
  type SandboxLimits,
  type SandboxRunner,
} from "../types.ts";
import type { SandboxClient, SandboxCreateParams } from "./client.ts";

export interface ServerRunnerOptions {
  client: SandboxClient;
  /** Vercel region. Frankfurt, next to the database (GDPR). */
  region?: string;
  vcpus?: number;
  /** Upper bounds; a request can ask for less, never more. */
  limits?: SandboxLimits;
  /**
   * The AI final project (#20): how long a run may also wait for the real model, on top of its time limit (wall time
   * only: the CPU limit stays). Default AI_GATEWAY_WAIT_MS.
   */
  aiWaitMs?: number;
}

/** What a run of the AI final project may wait for the model in all, its tests together: two minutes. */
export const AI_GATEWAY_WAIT_MS = 120_000;

/** Grace on top of the harness's own timer before the command is killed. */
const KILL_GRACE_MS = 2_000;
/** Time for the sandbox to boot, receive files and stop, on top of the run itself. */
const SANDBOX_OVERHEAD_MS = 60_000;

/**
 * The sandbox for one run: no network, or for the AI final project (`aiGateway`, #20) the endpoint's host only, the
 * one exception to deny-all (PRD Decisions 2 and 8). A bad endpoint URL is an error, never an open network.
 */
export function sandboxCreateParams(
  limits: SandboxLimits,
  options: Pick<ServerRunnerOptions, "region" | "vcpus"> & { aiGateway?: AiGateway; waitMs?: number } = {},
): SandboxCreateParams {
  const host = options.aiGateway ? gatewayHost(options.aiGateway.url) : null;
  return {
    region: options.region ?? "fra1",
    networkPolicy: host ? { allowHost: host } : "deny-all",
    vcpus: options.vcpus ?? 1,
    timeoutMs: limits.timeoutMs + (host ? (options.waitMs ?? 0) : 0) + KILL_GRACE_MS + SANDBOX_OVERHEAD_MS,
    tags: { app: "pylab", purpose: host ? "ai-project" : "grading" },
  };
}

/** The host of the AI endpoint: https only (http only for a local address, in development and the e2e). */
export function gatewayHost(url: string): string {
  const parsed = new URL(url);
  const local = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) {
    throw new Error("the AI endpoint must be https");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("the AI endpoint URL is not plain");
  }
  return parsed.hostname.toLowerCase();
}

/**
 * One malloc arena for the whole process. glibc reserves 64 MB of address space for each extra arena, one per thread
 * that allocates, so threaded programs (band P5) would hit the 128 MB address-space cap long before using memory.
 */
const HARNESS_ENV = { MALLOC_ARENA_MAX: "1" };

/**
 * Server runner for placement tests and exams. Hidden tests are sent straight
 * to a fresh sandbox and never reach the browser; return
 * `toPublicResult(result)` to the client.
 */
export function createServerRunner(options: ServerRunnerOptions): SandboxRunner {
  const maxLimits = options.limits ?? DEFAULT_LIMITS;
  const kind = options.client.kind;
  return {
    kind,
    async run(input: RunRequest, runOptions: RunOptions = {}): Promise<RunResult> {
      const { request, limits } = normalizeRequest(input, maxLimits);
      const nonce = newNonce();
      const gateway = runOptions.aiGateway;
      const waitMs = gateway ? (options.aiWaitMs ?? AI_GATEWAY_WAIT_MS) : 0;
      const config = buildHarnessConfig(request, limits, nonce, true, gateway ? { ...gateway, waitMs } : undefined);
      const started = performance.now();
      const sandbox = await options.client.create(
        sandboxCreateParams(limits, { ...options, ...(gateway ? { aiGateway: gateway, waitMs } : {}) }),
        runOptions.signal,
      );
      try {
        await sandbox.writeFiles([
          { path: "harness.py", content: HARNESS_SOURCE },
          { path: "pylab_ai.py", content: PYLAB_AI_SOURCE },
          { path: "request.json", content: JSON.stringify(config) },
        ]);
        const runStarted = performance.now();
        const command = await sandbox.runCommand({
          cmd: "python3",
          args: ["-I", "-X", "utf8", `${sandbox.workdir}/harness.py`, `${sandbox.workdir}/request.json`],
          cwd: sandbox.workdir,
          env: HARNESS_ENV,
          timeoutMs: limits.timeoutMs + waitMs + KILL_GRACE_MS,
          signal: runOptions.signal,
        });
        const runMs = performance.now() - runStarted;
        const durationMs = Math.round(performance.now() - started);
        const stdout = await command.stdout();
        const parsed = parseHarnessOutput(stdout, nonce, kind, durationMs, request);
        if (parsed) return parsed;
        // No trustworthy result: killed by the timeout, the CPU limit (SIGXCPU) or the OOM killer, or tampered with.
        // 152 is SIGXCPU from the CPU-time limit; 137 is SIGKILL from the wall-clock kill.
        const cpuLimit = command.exitCode === 152;
        const wallKill = (command.exitCode === 137 || command.exitCode < 0) && runMs >= limits.timeoutMs + waitMs;
        const status = cpuLimit || wallKill ? "timeout" : "crashed";
        return emptyResult(kind, status, durationMs, (await command.stderr()).slice(-2000));
      } finally {
        await sandbox.stop().catch(() => undefined);
      }
    },
    async dispose() {},
  };
}
