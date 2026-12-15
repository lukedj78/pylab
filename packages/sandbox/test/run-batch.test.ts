import { describe, expect, it } from "vitest";
import { type Batch, batchSchema, formatReport, runBatch } from "../scripts/batch.ts";
import { localProcessClient } from "../src/server/local-client.ts";
import { createServerRunner } from "../src/server/runner.ts";
import type { SandboxRunner } from "../src/types.ts";

const SECRET = "zebra-7731";

const batch: Batch = [
  { id: "ok-1", group: "m1", code: "print(int(input()) * 2)", cases: [{ name: "doubles", stdin: "4", stdout: "8" }] },
  {
    id: "wrong-1",
    group: "m1",
    code: `print("${SECRET}")`,
    cases: [{ name: "prints the answer", stdout: `${SECRET}!` }],
  },
  {
    id: "raises-1",
    group: "m2",
    code: `raise ValueError("${SECRET}")`,
    cases: [
      { name: "first", stdout: SECRET },
      { name: "second", stdout: SECRET },
    ],
  },
  { id: "loops-1", group: "m2", code: "while True: pass", cases: [{ name: "ends", stdout: "done" }] },
];

describe("run-batch on the server runner (local client)", () => {
  const runner = createServerRunner({
    client: localProcessClient(),
    limits: { timeoutMs: 1_000, memoryMb: 128, maxOutputBytes: 64 * 1024 },
  });

  it("fails each broken entry by id, groups by module and never shows a program or an output", async () => {
    const outcome = await runBatch(batch, [runner]);
    expect(outcome.failures.map((f) => [f.id, f.status, `${f.passed}/${f.total}`])).toEqual([
      ["wrong-1", "wrong output", "0/1"],
      ["raises-1", "error (ValueError)", "0/2"],
      ["loops-1", "timeout", "0/1"],
    ]);
    expect(outcome.groups).toEqual([
      { group: "m1", entries: 2, passed: 1 },
      { group: "m2", entries: 2, passed: 0 },
    ]);

    const report = formatReport(outcome);
    expect(report).toContain("1/4 pass on local");
    expect(report).toContain("| raises-1 | m2 | local | error (ValueError) | 0/2 |");
    expect(report).not.toContain(SECRET);
    expect(report).not.toContain("print");
    expect(report).not.toContain("prints the answer");
  });
});

describe("run-batch", () => {
  const passing = (kind: "pyodide" | "local"): SandboxRunner => ({
    kind,
    run: async (request) => ({
      runner: kind,
      status: "ok",
      stdout: "",
      stderr: "",
      testOutput: "",
      outputTruncated: false,
      error: null,
      testsRan: true,
      tests: (request.cases ?? []).map((c) => ({ name: c.name, passed: true, message: null, errorType: null })),
      missing: [],
      allPassed: true,
      durationMs: 1,
    }),
    dispose: async () => {},
  });

  it("needs an entry to pass on every runner", async () => {
    const broken: SandboxRunner = {
      ...passing("pyodide"),
      run: async (request) =>
        request.code.includes("2") ? Promise.reject(new TypeError(SECRET)) : passing("pyodide").run(request),
    };
    const outcome = await runBatch(batch.slice(0, 1), [broken, passing("local")]);
    expect(outcome.failures).toEqual([
      { id: "ok-1", group: "m1", runner: "pyodide", status: "crashed (TypeError)", passed: 0, total: 1 },
    ]);
    expect(formatReport(outcome)).not.toContain(SECRET);
  });

  it("runs a server-only entry on the server runners, never in Pyodide", async () => {
    const seen: string[] = [];
    const watching = (kind: "local" | "pyodide"): SandboxRunner => ({
      ...passing(kind),
      run: async (request) => {
        seen.push(kind);
        return passing(kind).run(request);
      },
    });
    const outcome = await runBatch(
      [{ ...batch[0], serverOnly: true } as Batch[number]],
      [watching("pyodide"), watching("local")],
    );
    expect(seen).toEqual(["local"]);
    expect(outcome.failures).toEqual([]);
    expect(outcome.groups).toEqual([{ group: "m1", entries: 1, passed: 1 }]);
  });

  it("passes an entry's requires to the runner and names what is missing", async () => {
    const strict = (kind: "pyodide" | "local"): SandboxRunner => ({
      ...passing(kind),
      run: async (request) => {
        const result = await passing(kind).run(request);
        return { ...result, missing: request.requires ?? [], allPassed: (request.requires ?? []).length === 0 };
      },
    });
    const outcome = await runBatch(
      [{ ...batch[0], requires: ["open", "with"] } as Batch[number]],
      [strict("pyodide"), strict("local")],
    );
    expect(outcome.failures.map((f) => [f.runner, f.status])).toEqual([
      ["local", "missing (open, with)"],
      ["pyodide", "missing (open, with)"],
    ]);
  });

  it("reports a clean batch with no failure table", async () => {
    const report = formatReport(await runBatch(batch, [passing("pyodide"), passing("local")]));
    expect(report).toContain("4/4 pass on pyodide + local");
    expect(report).not.toContain("Failing item");
  });

  it("refuses an empty batch and an entry without tests", () => {
    expect(batchSchema.safeParse([]).success).toBe(false);
    expect(batchSchema.safeParse([{ id: "a", group: "m", code: "", cases: [] }]).success).toBe(false);
  });
});
