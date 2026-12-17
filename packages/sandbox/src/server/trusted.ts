import type { AiRecording } from "@pylab/contracts";
import { z } from "zod";
import { HARNESS_SOURCE, PYLAB_AI_SOURCE } from "../harness/source.ts";
import { DEFAULT_LIMITS, type SandboxLimits, type SandboxRunner } from "../types.ts";
import type { SandboxClient } from "./client.ts";
import { createServerRunner, sandboxCreateParams } from "./runner.ts";

/**
 * The trusted runner (#7): runs code PyLab writes itself (reference solutions, starters, buggy programs, lesson
 * examples) to check content before and after it is published. Same harness, same limits (5 s, 128 MB, 64 KB of
 * output) and same results as the server sandbox, but without a microVM: the client is a plain Python process with an
 * empty environment (`localProcessClient` in development and CI, the Python function of the deployment in production).
 * Never give it code from a learner or from anyone outside: that goes to the sandbox.
 */
export interface TrustedRunner extends SandboxRunner {
  /**
   * The constructs each program uses, found with the harness's own `ast` rules (the ones `requires` is graded with),
   * without running anything. `null` for a program Python cannot parse.
   */
  constructs(sources: readonly string[]): Promise<readonly (readonly string[] | null)[]>;
  /**
   * Runs a program once, as `python main.py` would, and reports what it printed and the last line of the traceback
   * exactly as Python writes it (`NameError: name 'x' is not defined. Did you mean: 'y'?`, a SyntaxError, a qualified
   * `json.decoder.JSONDecodeError`): what a lesson's example promises. The sandbox's own result rebuilds that line from
   * the exception and can differ.
   */
  example(input: ExampleInput): Promise<ExampleResult>;
}

export interface ExampleInput {
  code: string;
  stdin?: string;
  ai?: readonly AiRecording[];
}

export interface ExampleResult {
  /** `timeout` past the time limit; `crashed` when the process gave no answer. */
  status: "ok" | "timeout" | "crashed";
  stdout: string;
  /** The traceback's last line, or null when the program ended normally. */
  error: string | null;
}

export interface TrustedRunnerOptions {
  client: SandboxClient;
  limits?: SandboxLimits;
}

/**
 * Scans a JSON list of sources with the harness's `_constructs`. `-I` leaves the script's folder off `sys.path`, so the
 * script puts it back to import the harness written next to it. The last line of stdout is the answer.
 */
export const SCAN_SOURCE = `import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
import harness
with open(sys.argv[1], encoding="utf-8") as f:
    sources = json.load(f)
found = [harness._constructs(source) for source in sources]
sys.stdout.write("\\n" + json.dumps([None if names is None else sorted(names) for names in found]) + "\\n")
`;

/**
 * Runs one program for `example`: the harness's quiet `input()`, `pylab_ai` and audit hook, stdout captured, and the
 * traceback's last line as Python prints it. The answer is the last line of stdout, after the program's own output.
 */
export const EXAMPLE_SOURCE = `import builtins, io, json, os, sys, traceback
here = os.path.dirname(os.path.abspath(sys.argv[0]))
sys.path.insert(0, here)
import harness
with open(sys.argv[1], encoding="utf-8") as f:
    cfg = json.load(f)
os.unlink(sys.argv[1])
work = os.path.join(here, "work")
os.makedirs(work, exist_ok=True)
os.chdir(work)
harness._ai_installer(json.dumps(cfg.get("ai") or []))()
# The harness's guards, as for a graded run (defence in depth, not isolation): process creation sealed (fork_exec
# included), and the audit hook that refuses sockets, ctypes and /proc.
harness._install_guards()
builtins.input = harness._quiet_input
sys.stdin = io.StringIO(cfg.get("stdin") or "")
real = sys.stdout
sys.stdout = out = io.StringIO()
error = None
try:
    try:
        exec(compile(cfg["code"], "main.py", "exec"), {"__name__": "__main__", "__file__": "main.py"})
    finally:
        harness._wait_for_threads()
except BaseException as exc:
    # The last line Python prints, as a reader of the traceback sees it (sys.exit() included).
    error = "".join(traceback.format_exception(exc)).strip().split("\\n")[-1]
sys.stdout = real
real.write("\\n" + json.dumps({"stdout": out.getvalue(), "error": error}) + "\\n")
real.flush()
os._exit(0)
`;

/** Sources per scan process: a few hundred programs parse in well under a second. */
const SCAN_BATCH = 400;
const SCAN_TIMEOUT_MS = 30_000;

const scanSchema = z.array(z.array(z.string()).nullable());
const exampleSchema = z.object({ stdout: z.string(), error: z.string().nullable() });
/** Grace on top of the time limit before the example's process is killed. */
const EXAMPLE_GRACE_MS = 2_000;

function parseJson(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? "");
  } catch {
    return null;
  }
}

export function createTrustedRunner(options: TrustedRunnerOptions): TrustedRunner {
  const limits = options.limits ?? DEFAULT_LIMITS;
  const runner = createServerRunner({ client: options.client, limits });

  async function scan(sources: readonly string[]): Promise<(string[] | null)[]> {
    const handle = await options.client.create(sandboxCreateParams(limits));
    try {
      await handle.writeFiles([
        { path: "harness.py", content: HARNESS_SOURCE },
        { path: "scan.py", content: SCAN_SOURCE },
        { path: "sources.json", content: JSON.stringify(sources) },
      ]);
      const done = await handle.runCommand({
        cmd: "python3",
        args: ["-I", "-X", "utf8", `${handle.workdir}/scan.py`, `${handle.workdir}/sources.json`],
        cwd: handle.workdir,
        timeoutMs: SCAN_TIMEOUT_MS,
      });
      const lines = (await done.stdout()).trim().split("\n");
      const parsed = done.exitCode === 0 ? scanSchema.safeParse(parseJson(lines.at(-1))) : null;
      if (!parsed?.success || parsed.data.length !== sources.length) {
        // The exit code only: stderr can quote a program.
        throw new Error(`construct scan failed (exit ${done.exitCode})`);
      }
      return parsed.data;
    } finally {
      await handle.stop().catch(() => undefined);
    }
  }

  async function example(input: ExampleInput): Promise<ExampleResult> {
    const handle = await options.client.create(sandboxCreateParams(limits));
    try {
      await handle.writeFiles([
        { path: "harness.py", content: HARNESS_SOURCE },
        { path: "pylab_ai.py", content: PYLAB_AI_SOURCE },
        { path: "example.py", content: EXAMPLE_SOURCE },
        { path: "example.json", content: JSON.stringify({ code: input.code, stdin: input.stdin, ai: input.ai ?? [] }) },
      ]);
      const started = performance.now();
      const done = await handle.runCommand({
        cmd: "python3",
        args: ["-I", "-X", "utf8", `${handle.workdir}/example.py`, `${handle.workdir}/example.json`],
        cwd: handle.workdir,
        env: { MALLOC_ARENA_MAX: "1" },
        timeoutMs: limits.timeoutMs + EXAMPLE_GRACE_MS,
      });
      const lines = (await done.stdout()).trim().split("\n");
      const parsed = done.exitCode === 0 ? exampleSchema.safeParse(parseJson(lines.at(-1))) : null;
      if (parsed?.success) return { status: "ok", ...parsed.data };
      const timedOut = performance.now() - started >= limits.timeoutMs;
      return { status: timedOut ? "timeout" : "crashed", stdout: "", error: null };
    } finally {
      await handle.stop().catch(() => undefined);
    }
  }

  return {
    kind: runner.kind,
    example,
    run: (request, runOptions) => runner.run(request, runOptions),
    async constructs(sources) {
      const out: (string[] | null)[] = [];
      for (let i = 0; i < sources.length; i += SCAN_BATCH) out.push(...(await scan(sources.slice(i, i + SCAN_BATCH))));
      return out;
    },
    dispose: () => runner.dispose(),
  };
}
