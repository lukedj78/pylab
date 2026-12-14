// Node worker thread that plays the role of the browser Web Worker in tests.
import { parentPort } from "node:worker_threads";
import { loadPyodide } from "pyodide";
import type { ToWorker } from "../../src/pyodide/protocol.ts";
import { createWorkerHandler, type PyodideLike } from "../../src/pyodide/worker-core.ts";

if (!parentPort) throw new Error("must run as a worker thread");
const port = parentPort;
const handle = createWorkerHandler(
  async () => (await loadPyodide()) as unknown as PyodideLike,
  (message) => port.postMessage(message),
);
port.on("message", (message: ToWorker) => {
  void handle(message);
});
