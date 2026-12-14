import { buildHarnessConfig, emptyResult, newNonce, normalizeRequest, parseHarnessOutput } from "../core.ts";
import {
  DEFAULT_LIMITS,
  type RunOptions,
  type RunRequest,
  type RunResult,
  type SandboxLimits,
  type SandboxRunner,
} from "../types.ts";
import type { FromWorker, WorkerPort } from "./protocol.ts";

export interface PyodideRunnerOptions {
  /** Creates a fresh worker. Called again after a timeout, since the only way to stop Python in a worker is to terminate it. */
  createWorker: () => WorkerPort;
  /** Where Pyodide's files are served from. Self-host them in production so the CSP can stay strict. */
  indexURL?: string;
  limits?: SandboxLimits;
  /** How long Pyodide may take to download and boot. */
  bootTimeoutMs?: number;
}

/** Pyodide pins its own version; keep in step with package.json. */
export const PYODIDE_CDN = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";

interface LiveWorker {
  port: WorkerPort;
  ready: Promise<void>;
  pending: Map<number, (message: FromWorker | { type: "crash"; message: string }) => void>;
}

/**
 * Practice runner: Python in a Web Worker, so nothing leaves the learner's
 * browser and the server pays nothing. Never give it hidden tests: the browser
 * sees everything it runs. Memory cannot be capped; time is capped by
 * terminating the worker.
 */
export function createPyodideRunner(options: PyodideRunnerOptions): SandboxRunner & { warmup(): Promise<void> } {
  const maxLimits = options.limits ?? DEFAULT_LIMITS;
  const bootTimeoutMs = options.bootTimeoutMs ?? 60_000;
  let live: LiveWorker | null = null;
  let nextId = 1;
  let queue: Promise<unknown> = Promise.resolve();

  function kill(worker: LiveWorker, reason: string) {
    worker.port.terminate();
    for (const resolve of worker.pending.values()) resolve({ type: "crash", message: reason });
    worker.pending.clear();
    if (live === worker) live = null;
  }

  function start(): LiveWorker {
    const port = options.createWorker();
    const pending: LiveWorker["pending"] = new Map();
    let onReady: () => void = () => {};
    let onFail: (e: Error) => void = () => {};
    const ready = new Promise<void>((resolve, reject) => {
      onReady = resolve;
      onFail = reject;
    });
    const worker: LiveWorker = { port, ready, pending };
    const bootTimer = setTimeout(() => {
      onFail(new Error("Pyodide did not start in time"));
      kill(worker, "boot timeout");
    }, bootTimeoutMs);
    port.onMessage((message) => {
      if (message.type === "ready") {
        clearTimeout(bootTimer);
        onReady();
      } else if (message.type === "fatal" && message.id === null) {
        clearTimeout(bootTimer);
        onFail(new Error(message.message));
        kill(worker, message.message);
      } else if (message.id !== null) {
        pending.get(message.id)?.(message);
        pending.delete(message.id);
      }
    });
    port.onError((error) => {
      clearTimeout(bootTimer);
      onFail(new Error(String(error)));
      kill(worker, String(error));
    });
    port.postMessage({ type: "init", indexURL: options.indexURL });
    // Avoid an unhandled rejection when nobody awaits a failed boot.
    ready.catch(() => {});
    return worker;
  }

  async function runOne(input: RunRequest, runOptions: RunOptions): Promise<RunResult> {
    const { request, limits } = normalizeRequest(input, maxLimits);
    live ??= start();
    const worker = live;
    await worker.ready;
    const nonce = newNonce();
    const id = nextId++;
    const started = performance.now();
    const reply = await new Promise<FromWorker | { type: "crash"; message: string } | { type: "timeout" }>(
      (resolve) => {
        const timer = setTimeout(() => {
          worker.pending.delete(id);
          kill(worker, "timeout");
          resolve({ type: "timeout" });
        }, limits.timeoutMs);
        const abort = () => {
          clearTimeout(timer);
          kill(worker, "aborted");
        };
        runOptions.signal?.addEventListener("abort", abort, { once: true });
        worker.pending.set(id, (message) => {
          clearTimeout(timer);
          runOptions.signal?.removeEventListener("abort", abort);
          resolve(message);
        });
        worker.port.postMessage({ type: "run", id, config: buildHarnessConfig(request, limits, nonce, false) });
      },
    );
    const durationMs = Math.round(performance.now() - started);
    if (reply.type === "timeout") return emptyResult("pyodide", "timeout", durationMs);
    if (reply.type === "result") {
      return (
        parseHarnessOutput(reply.output, nonce, "pyodide", durationMs, request) ??
        emptyResult("pyodide", "crashed", durationMs)
      );
    }
    const message = "message" in reply ? reply.message : "";
    return emptyResult(
      "pyodide",
      /memory|out of bounds|grow/i.test(message) ? "memory" : "crashed",
      durationMs,
      message,
    );
  }

  return {
    kind: "pyodide",
    run(request, runOptions = {}) {
      const result = queue.then(() => runOne(request, runOptions));
      queue = result.catch(() => {});
      return result;
    },
    async warmup() {
      live ??= start();
      await live.ready;
    },
    async dispose() {
      if (live) kill(live, "disposed");
    },
  };
}
