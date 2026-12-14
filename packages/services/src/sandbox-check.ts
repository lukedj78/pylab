import type { RunnerKind, RunResult, SandboxRunner } from "@pylab/sandbox";
import { serverRunner } from "./sandbox.ts";

export interface SandboxCheck {
  name: string;
  ok: boolean;
  ms: number;
  /** What was seen when the check failed (a status or an error type), never the code or the tests. */
  detail?: string;
}

export interface SandboxCheckReport {
  ok: boolean;
  runner: RunnerKind;
  /** Wall time of the whole check; the probes run in parallel, each in its own fresh sandbox. */
  ms: number;
  checks: SandboxCheck[];
}

const probes: { name: string; code: string; tests?: string; expect: (result: RunResult) => string | null }[] = [
  {
    // The path practice takes for an item with hidden tests (practice.ts): the tests go to the sandbox, never out.
    name: "hidden tests pass on a correct solution",
    code: "def double(x):\n    return x * 2\n",
    tests: [
      "from solution import double",
      "def test_hidden_a():\n    expect_equal(double(21), 42)",
      "def test_hidden_b():\n    expect_equal(double(-3), -6)",
    ].join("\n"),
    expect: (r) =>
      r.allPassed && r.tests.length === 2
        ? null
        : `status ${r.status}, ${r.tests.filter((t) => t.passed).length}/2 passed`,
  },
  {
    name: "hidden tests fail on a wrong solution",
    code: "def double(x):\n    return x + 2\n",
    tests: "from solution import double\ndef test_hidden():\n    expect_equal(double(5), 10)",
    expect: (r) => (r.status === "ok" && !r.allPassed && r.tests.length === 1 ? null : `status ${r.status}`),
  },
  {
    name: "time limit stops an infinite loop",
    code: "while True:\n    pass\n",
    expect: (r) => (r.status === "timeout" ? null : `status ${r.status}`),
  },
  {
    name: "memory limit stops a huge allocation",
    code: "data = bytearray(1100 * 1024 * 1024)\n",
    expect: (r) => (r.status === "memory" ? null : `status ${r.status}`),
  },
  {
    name: "harness refuses sockets",
    code: "import socket\nsocket.create_connection(('1.1.1.1', 80), timeout=2)\n",
    expect: (r) =>
      r.status === "error" && ["PermissionError", "OSError"].includes(r.error?.type ?? "")
        ? null
        : `status ${r.status}, ${r.error?.type ?? "no error"}`,
  },
];

/**
 * A live check of the server sandbox with the runner production uses (`serverRunner()`): hidden tests, the time and
 * memory limits and the harness's refusal of sockets (the microVM's deny-all network is checked by `test:live`). Behind `/api/health/sandbox` and the post-deploy smoke test, because the
 * configuration (OIDC token, region, network policy) only shows when the deployed app boots a real sandbox. The report
 * names the checks and what failed, never a program or a test.
 */
export async function checkServerSandbox(runner: SandboxRunner = serverRunner()): Promise<SandboxCheckReport> {
  const started = Date.now();
  const checks = await Promise.all(
    probes.map(async (probe): Promise<SandboxCheck> => {
      const t0 = Date.now();
      try {
        const result = await runner.run({ code: probe.code, tests: probe.tests });
        const detail = probe.expect(result);
        return { name: probe.name, ok: detail === null, ms: Date.now() - t0, ...(detail ? { detail } : {}) };
      } catch (error) {
        const detail = error instanceof Error ? error.name : "error";
        return { name: probe.name, ok: false, ms: Date.now() - t0, detail };
      }
    }),
  );
  return { ok: checks.every((c) => c.ok), runner: runner.kind, ms: Date.now() - started, checks };
}
