import type { AiRecording } from "@pylab/contracts";
import { z } from "zod";
import {
  type AiGateway,
  DEFAULT_LIMITS,
  type PublicRunResult,
  pythonErrorSchema,
  type RunnerKind,
  type RunRequest,
  type RunResult,
  runRequestSchema,
  type SandboxLimits,
  sandboxLimitsSchema,
  type TestResult,
  testResultSchema,
} from "./types.ts";

/** The JSON body the harness expects. */
export interface HarnessConfig {
  nonce: string;
  code: string;
  tests: string | null;
  /** Output tests: the stdin of each run. Expected outputs are not sent. */
  cases: string[] | null;
  /** Constructs the code must use, checked with `ast` before it runs. */
  requires: string[];
  stdin: string;
  /** The recorded responses of the simulated model (`pylab_ai`). */
  ai: AiRecording[];
  /** The AI exam's final project (#20, server only): the real model's endpoint, the run's token and the wait allowed. */
  aiGateway?: AiGateway & { waitMs: number };
  timeoutMs: number;
  memoryMb: number;
  maxOutputBytes: number;
  enforceLimits: boolean;
}

const harnessPayloadSchema = z.object({
  v: z.literal(1),
  status: z.enum(["ok", "error", "timeout", "memory"]),
  stdout: z.string(),
  stderr: z.string(),
  testOutput: z.string(),
  outputTruncated: z.boolean(),
  error: pythonErrorSchema.nullable(),
  testsRan: z.boolean(),
  tests: z.array(testResultSchema),
  cases: z
    .array(z.object({ stdout: z.string(), stderr: z.string(), error: pythonErrorSchema.nullable() }))
    .nullable()
    .default(null),
  missing: z.array(z.string()),
});

/**
 * The output comparison every runner uses: line endings normalised, trailing
 * spaces on each line and trailing empty lines ignored, nothing else.
 * Same rule as `normalizeOutput` in @pylab/curriculum.
 */
export function normalizeOutput(output: string): string {
  return output
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n+$/, "");
}

export function outputsMatch(actual: string, expected: string): boolean {
  return normalizeOutput(actual) === normalizeOutput(expected);
}

/** Validates a request and fills in limits, capped by the runner's own maximums. */
export function normalizeRequest(
  request: RunRequest,
  defaults: SandboxLimits = DEFAULT_LIMITS,
): { request: RunRequest; limits: SandboxLimits } {
  const parsed = runRequestSchema.parse(request);
  const limits = sandboxLimitsSchema.parse({
    timeoutMs: Math.min(parsed.limits?.timeoutMs ?? defaults.timeoutMs, defaults.timeoutMs),
    memoryMb: Math.min(parsed.limits?.memoryMb ?? defaults.memoryMb, defaults.memoryMb),
    maxOutputBytes: Math.min(parsed.limits?.maxOutputBytes ?? defaults.maxOutputBytes, defaults.maxOutputBytes),
  });
  return { request: parsed, limits };
}

export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `@@pylab:${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}@@`;
}

export function buildHarnessConfig(
  request: RunRequest,
  limits: SandboxLimits,
  nonce: string,
  enforceLimits: boolean,
  aiGateway?: AiGateway & { waitMs: number },
): HarnessConfig {
  return {
    ...(aiGateway ? { aiGateway } : {}),
    nonce,
    code: request.code,
    tests: request.tests && request.tests.trim() !== "" ? request.tests : null,
    cases: request.cases ? request.cases.map((c) => c.stdin ?? "") : null,
    requires: request.requires ?? [],
    stdin: request.stdin ?? "",
    ai: request.ai ?? [],
    timeoutMs: limits.timeoutMs,
    memoryMb: limits.memoryMb,
    maxOutputBytes: limits.maxOutputBytes,
    enforceLimits,
  };
}

/** A result for runs that produced no valid harness output. */
export function emptyResult(
  runner: RunnerKind,
  status: "timeout" | "memory" | "crashed",
  durationMs: number,
  stderr = "",
): RunResult {
  return {
    runner,
    status,
    stdout: "",
    stderr,
    testOutput: "",
    outputTruncated: false,
    error: null,
    testsRan: false,
    tests: [],
    missing: [],
    allPassed: false,
    durationMs,
  };
}

/**
 * Finds the single result line that starts with the nonce. More than one, or
 * none, means the output cannot be trusted and the run counts as crashed.
 */
export function parseHarnessOutput(
  output: string,
  nonce: string,
  runner: RunnerKind,
  durationMs: number,
  request?: RunRequest,
): RunResult | null {
  const lines = output.split("\n").filter((line) => line.startsWith(nonce));
  if (lines.length !== 1) return null;
  let payload: z.infer<typeof harnessPayloadSchema>;
  try {
    payload = harnessPayloadSchema.parse(JSON.parse((lines[0] as string).slice(nonce.length)));
  } catch {
    return null;
  }
  const { v: _v, cases: caseRuns, missing: reported, ...rest } = payload;
  // Only names that were asked for: anything else in the line did not come from the check.
  const required = request?.requires ?? [];
  const missing = reported.filter((name) => required.includes(name));
  let tests = rest.tests;
  let testsRan = rest.testsRan;
  if (request?.cases) {
    if (caseRuns === null && rest.status === "ok") return null;
    tests = gradeCases(request.cases, caseRuns ?? []);
    testsRan = (caseRuns?.length ?? 0) > 0;
  }
  const allPassed =
    rest.status === "ok" && testsRan && tests.length > 0 && tests.every((t) => t.passed) && missing.length === 0;
  return { runner, ...rest, tests, testsRan, missing, allPassed, durationMs };
}

type CaseRun = { stdout: string; stderr: string; error: z.infer<typeof pythonErrorSchema> | null };

/** Compares each run's output with the expected one, outside Python. Cases that did not run (timeout) fail. */
function gradeCases(cases: NonNullable<RunRequest["cases"]>, runs: CaseRun[]): TestResult[] {
  return cases.map((c, i) => {
    const run = runs[i];
    if (!run) return { name: c.name, passed: false, message: "did not run", errorType: null, stdout: null };
    if (run.error) {
      return {
        name: c.name,
        passed: false,
        message: `${run.error.type}: ${run.error.message}`,
        errorType: run.error.type,
        stdout: run.stdout,
      };
    }
    const passed = outputsMatch(run.stdout, c.stdout);
    return { name: c.name, passed, message: passed ? null : "output differs", errorType: null, stdout: run.stdout };
  });
}

/**
 * Strips everything that could reveal hidden tests: test messages, error types
 * raised inside tests and output printed while tests ran.
 */
export function toPublicResult(result: RunResult): PublicRunResult {
  const tests = result.tests.map((t) => ({ name: t.name, passed: t.passed }));
  return {
    status: result.status,
    stdout: result.stdout,
    outputTruncated: result.outputTruncated,
    error: result.error,
    tests,
    passedCount: tests.filter((t) => t.passed).length,
    total: tests.length,
    missing: result.missing,
    allPassed: result.allPassed,
  };
}
