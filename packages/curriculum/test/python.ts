import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { normalizeOutput } from "../src/define.ts";
import type { Construct } from "../src/types.ts";

const HARNESS = fileURLToPath(new URL("./harness.py", import.meta.url));

export interface RunResult {
  /** Normalized stdout. */
  readonly stdout: string;
  /** Last line of the traceback, or null when the program ended normally. */
  readonly error: string | null;
  readonly timedOut: boolean;
}

/**
 * Runs a program the way the sandbox does: 5 s, 1 MB of output, input() prompts not printed. With `ai`, `pylab_ai`
 * answers from those recorded responses (the item's), as in the sandbox.
 */
export function runPython(source: string, stdin = "", ai?: readonly unknown[]): RunResult {
  const result = spawnSync("python3", ["-I", HARNESS, "run", source], {
    input: stdin,
    ...(ai?.length ? { env: { ...process.env, PYLAB_AI_RECORDINGS: JSON.stringify(ai) } } : {}),
    encoding: "utf8",
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  });
  const timedOut = result.error !== undefined;
  const stderr = (result.stderr ?? "").trim();
  return {
    stdout: normalizeOutput(result.stdout ?? ""),
    error: timedOut ? "timeout" : result.status === 0 ? null : (stderr.split("\n").at(-1) ?? "error"),
    timedOut,
  };
}

/** The constructs each program uses, or null for a program Python cannot parse. */
export function constructsOf(sources: readonly string[]): readonly (readonly Construct[] | null)[] {
  const result = spawnSync("python3", ["-I", HARNESS, "constructs"], {
    input: JSON.stringify(sources),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`construct scan failed: ${result.stderr}`);
  return JSON.parse(result.stdout) as (Construct[] | null)[];
}

/**
 * The modules each program imports that only the server sandbox can run (`asyncio`, `threading`,
 * `concurrent.futures`), or null for a program Python cannot parse.
 */
export function serverModulesOf(sources: readonly string[]): readonly (readonly string[] | null)[] {
  const result = spawnSync("python3", ["-I", HARNESS, "server_modules"], {
    input: JSON.stringify(sources),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`server module scan failed: ${result.stderr}`);
  return JSON.parse(result.stdout) as (string[] | null)[];
}
