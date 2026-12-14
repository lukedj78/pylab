import { Worker } from "node:worker_threads";
import type { FromWorker, WorkerPort } from "../../src/pyodide/protocol.ts";

export function nodePyodideWorker(): WorkerPort {
  const worker = new Worker(new URL("./pyodide-node-worker.ts", import.meta.url));
  return {
    postMessage: (message) => worker.postMessage(message),
    onMessage: (handler) => worker.on("message", (m: FromWorker) => handler(m)),
    onError: (handler) => worker.on("error", handler),
    terminate: () => void worker.terminate(),
  };
}
