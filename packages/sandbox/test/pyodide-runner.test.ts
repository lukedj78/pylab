import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FromWorker, WorkerPort } from "../src/pyodide/protocol.ts";
import { createPyodideRunner } from "../src/pyodide/runner.ts";
import { aiSuite } from "./support/ai-suite.ts";
import { nodePyodideWorker } from "./support/node-worker-port.ts";
import { securitySuite } from "./support/security-suite.ts";

// 4 s, not 2: a cold worker (new after every timeout) imports urllib or socket slowly when the runner is busy, and the "no network" cases must end as errors, not as timeouts.
const BOOT_TIMEOUT_MS = 90_000;
const limits = { timeoutMs: 4_000, memoryMb: 128, maxOutputBytes: 64 * 1024 };
let workersCreated = 0;
const runner = createPyodideRunner({
  createWorker: () => {
    workersCreated++;
    return nodePyodideWorker();
  },
  limits,
  // The default 60 s is not enough when the CI runner (a shared Mac) is swapping: the boot, not the code, timed out.
  bootTimeoutMs: BOOT_TIMEOUT_MS,
});

// One more try if the boot still fails: a failed warmup starts a fresh worker. Two boots must fit in the hook's time.
beforeAll(
  async () => {
    try {
      await runner.warmup();
    } catch {
      await runner.warmup();
    }
  },
  2 * BOOT_TIMEOUT_MS + 30_000,
);
afterAll(() => runner.dispose());

describe("Pyodide runner", () => {
  securitySuite("pyodide", () => runner, { server: false, timeoutMs: limits.timeoutMs });
  aiSuite("pyodide", () => runner);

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

describe("Pyodide runner boot", () => {
  /** A worker that never starts the first time (an error) and starts the second time. */
  function flakyWorkers() {
    let created = 0;
    const createWorker = (): WorkerPort => {
      const attempt = ++created;
      let onMessage: (message: FromWorker) => void = () => {};
      let onError: (error: unknown) => void = () => {};
      return {
        postMessage: (message) => {
          if (message.type !== "init") return;
          queueMicrotask(() => (attempt === 1 ? onError(new Error("network")) : onMessage({ type: "ready" })));
        },
        onMessage: (handler) => {
          onMessage = handler;
        },
        onError: (handler) => {
          onError = handler;
        },
        terminate: () => {},
      };
    };
    return { createWorker, created: () => created };
  }

  it("starts a fresh worker when warmup is called again after a failed boot", async () => {
    const workers = flakyWorkers();
    const flaky = createPyodideRunner({ createWorker: workers.createWorker });
    await expect(flaky.warmup()).rejects.toThrow("network");
    await expect(flaky.warmup()).resolves.toBeUndefined();
    expect(workers.created()).toBe(2);
    await flaky.dispose();
  });
});
