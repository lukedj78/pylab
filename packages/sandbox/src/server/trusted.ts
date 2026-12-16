import { z } from "zod";
import { HARNESS_SOURCE } from "../harness/source.ts";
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

/** Sources per scan process: a few hundred programs parse in well under a second. */
const SCAN_BATCH = 400;
const SCAN_TIMEOUT_MS = 30_000;

const scanSchema = z.array(z.array(z.string()).nullable());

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

  return {
    kind: runner.kind,
    run: (request, runOptions) => runner.run(request, runOptions),
    async constructs(sources) {
      const out: (string[] | null)[] = [];
      for (let i = 0; i < sources.length; i += SCAN_BATCH) out.push(...(await scan(sources.slice(i, i + SCAN_BATCH))));
      return out;
    },
    dispose: () => runner.dispose(),
  };
}
