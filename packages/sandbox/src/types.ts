import { aiRecordingsSchema } from "@pylab/contracts";
import { z } from "zod";

/**
 * Limits for one execution. The server defaults come from the 14 December 2026
 * decisions (5 s, 128 MB) and are meant to be tuned with real data.
 */
export const sandboxLimitsSchema = z.object({
  /** Wall-clock budget for the learner's code plus all tests. */
  timeoutMs: z.number().int().min(100).max(30_000),
  /** Address-space cap for the Python process (server only; Pyodide cannot cap memory). */
  memoryMb: z.number().int().min(64).max(1024),
  /** Cap on captured stdout and on captured stderr, each, in characters. */
  maxOutputBytes: z
    .number()
    .int()
    .min(1024)
    .max(1024 * 1024),
});
export type SandboxLimits = z.infer<typeof sandboxLimitsSchema>;

export const DEFAULT_LIMITS: SandboxLimits = {
  timeoutMs: 5_000,
  memoryMb: 128,
  maxOutputBytes: 64 * 1024,
};

export const runRequestSchema = z.object({
  /** The learner's code, run as `main.py`. */
  code: z.string().max(100_000),
  /**
   * Test module source: functions named `test_*`, which can import from
   * `solution` and use `expect_equal`, `expect_close` and `expect_raises`.
   * When set, the learner's module runs with `__name__ == "solution"`.
   */
  tests: z.string().max(200_000).optional(),
  /**
   * Output tests: the program runs once per case, from scratch, with the case's
   * stdin, and its stdout must match `stdout` (see `normalizeOutput`). Expected
   * outputs stay in TypeScript and never enter the Python process. When set,
   * `tests` and `stdin` are ignored.
   */
  cases: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        stdin: z.string().max(100_000).optional(),
        stdout: z.string().max(100_000),
      }),
    )
    .min(1)
    .max(50)
    .optional(),
  /**
   * Constructs the learner's code must use (an item's `requires`, e.g. `open` and `with` in a file exercise), found
   * with Python's `ast` before the code runs. A run that misses any of them is never `allPassed` and lists them in
   * `missing`. Names follow `Construct` in @pylab/curriculum; a name the harness does not know is always missing.
   */
  requires: z
    .array(z.string().regex(/^[a-z_]{1,40}$/))
    .max(40)
    .optional(),
  /** Text served to `input()`. `input("prompt")` never writes its prompt, so prompts do not change graded output. */
  stdin: z.string().max(100_000).optional(),
  /**
   * The recorded responses `pylab_ai` answers from (an AI exercise's `ai`, #231). The simulated model never makes an
   * answer up: a request none of them matches raises `NoRecordedResponse`. Without it, every call raises.
   */
  ai: aiRecordingsSchema.optional(),
  limits: sandboxLimitsSchema.partial().optional(),
});
export type RunRequest = z.infer<typeof runRequestSchema>;

export const runStatusSchema = z.enum([
  /** The code ran to the end (tests may still have failed). */
  "ok",
  /** The learner's code raised an exception or has a syntax error. */
  "error",
  /** The time budget ran out. */
  "timeout",
  /** The memory cap was hit. */
  "memory",
  /** The runner produced no valid result (killed, tampered with, infrastructure error). */
  "crashed",
]);
export type RunStatus = z.infer<typeof runStatusSchema>;

export const pythonErrorSchema = z.object({
  type: z.string(),
  message: z.string(),
  /** Line in the learner's code, when known. */
  line: z.number().int().nullable(),
  /** Traceback limited to frames from the learner's code. */
  traceback: z.string(),
});
export type PythonError = z.infer<typeof pythonErrorSchema>;

export const testResultSchema = z.object({
  name: z.string(),
  passed: z.boolean(),
  message: z.string().nullable(),
  errorType: z.string().nullable(),
  /** Output tests only: what the program printed for this case. */
  stdout: z.string().nullable().optional(),
});
export type TestResult = z.infer<typeof testResultSchema>;

export const runnerKindSchema = z.enum(["pyodide", "vercel", "local"]);
export type RunnerKind = z.infer<typeof runnerKindSchema>;

export const runResultSchema = z.object({
  runner: runnerKindSchema,
  status: runStatusSchema,
  stdout: z.string(),
  stderr: z.string(),
  /** stdout and stderr printed while the tests ran. Can echo hidden test inputs: never send it to the browser for hidden tests. */
  testOutput: z.string(),
  outputTruncated: z.boolean(),
  error: pythonErrorSchema.nullable(),
  /** Whether the test module was loaded. False when there were no tests or the learner's code failed first. */
  testsRan: z.boolean(),
  tests: z.array(testResultSchema),
  /** The constructs in `requires` the code does not use, in request order. Empty without `requires`. */
  missing: z.array(z.string()),
  /** True only when the code ran, tests ran, there is at least one test, every test passed and nothing is `missing`. */
  allPassed: z.boolean(),
  durationMs: z.number(),
});
export type RunResult = z.infer<typeof runResultSchema>;

/**
 * What may leave the server after a run with hidden tests: per-test pass/fail
 * and the learner's own error, never test messages or output produced while
 * the tests ran (both can reveal expected values).
 */
export const publicRunResultSchema = z.object({
  status: runStatusSchema,
  stdout: z.string(),
  outputTruncated: z.boolean(),
  error: pythonErrorSchema.nullable(),
  tests: z.array(z.object({ name: z.string(), passed: z.boolean() })),
  passedCount: z.number().int(),
  total: z.number().int(),
  missing: z.array(z.string()),
  allPassed: z.boolean(),
});
export type PublicRunResult = z.infer<typeof publicRunResultSchema>;

/**
 * The AI exam's final project (#20, PRD Decisions 2 and 8): `pylab_ai` calls the real model through PyLab's endpoint
 * at `url`, with a token valid for this run of this attempt only. The server sandbox's network then lets that one host
 * through, and nothing else; the provider's key stays on PyLab's side.
 */
export interface AiGateway {
  readonly url: string;
  readonly token: string;
}

export interface RunOptions {
  signal?: AbortSignal;
  /** Server runner only: the run may call the real model through this endpoint (#20). */
  aiGateway?: AiGateway;
}

/**
 * The port. Pages, jobs and agents depend on this interface only, so the
 * provider behind it can change without touching them (same pattern as billing).
 */
export interface SandboxRunner {
  readonly kind: RunnerKind;
  run(request: RunRequest, options?: RunOptions): Promise<RunResult>;
  dispose(): Promise<void>;
}
