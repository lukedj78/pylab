/// <reference lib="webworker" />
// Browser Web Worker entry. Bundle it with
// `new Worker(new URL("@pylab/sandbox/browser/worker", import.meta.url), { type: "module" })`.
import { loadPyodide } from "pyodide";
import type { FromWorker, ToWorker } from "./protocol.ts";
import { createWorkerHandler, type PyodideLike } from "./worker-core.ts";

declare const self: DedicatedWorkerGlobalScope;

const handle = createWorkerHandler(
  async (indexURL) => (await loadPyodide(indexURL ? { indexURL } : {})) as unknown as PyodideLike,
  (message: FromWorker) => self.postMessage(message),
);

self.addEventListener("message", (event: MessageEvent<ToWorker>) => {
  void handle(event.data);
});
