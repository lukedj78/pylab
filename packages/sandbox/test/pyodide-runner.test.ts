import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPyodideRunner } from "../src/pyodide/runner.ts";
import { nodePyodideWorker } from "./support/node-worker-port.ts";
import { securitySuite } from "./support/security-suite.ts";

// 4 s, not 2: a cold worker (new after every timeout) imports urllib or socket slowly when the runner is busy, and the "no network" cases must end as errors, not as timeouts.
const limits = { timeoutMs: 4_000, memoryMb: 128, maxOutputBytes: 64 * 1024 };
let workersCreated = 0;
const runner = createPyodideRunner({
  createWorker: () => {
    workersCreated++;
    return nodePyodideWorker();
  },
  limits,
});

beforeAll(() => runner.warmup());
afterAll(() => runner.dispose());

describe("Pyodide runner", () => {
  securitySuite("pyodide", () => runner, { server: false, timeoutMs: limits.timeoutMs });

  it("blocks the JavaScript bridge", async () => {
    const result = await runner.run({ code: "import js" });
    expect(result.error?.type).toBe("ImportError");
  });

  it("starts a new worker after a timeout and keeps working", async () => {
    const before = workersCreated;
    expect((await runner.run({ code: "while True: pass" })).status).toBe("timeout");
    const result = await runner.run({ code: "print('back')" });
    expect(result.stdout).toBe("back\n");
    expect(workersCreated).toBe(before + 1);
  });

  it("runs requests one at a time", async () => {
    const results = await Promise.all([1, 2, 3].map((n) => runner.run({ code: `print(${n})` })));
    expect(results.map((r) => r.stdout)).toEqual(["1\n", "2\n", "3\n"]);
  });

  it("never asks for more time than its own limit", async () => {
    const started = Date.now();
    const result = await runner.run({ code: "while True: pass", limits: { timeoutMs: 30_000 } });
    expect(result.status).toBe("timeout");
    expect(Date.now() - started).toBeLessThan(limits.timeoutMs + 3_000);
  });
});
