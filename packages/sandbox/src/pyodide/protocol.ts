import type { HarnessConfig } from "../core.ts";

export type ToWorker = { type: "init"; indexURL?: string } | { type: "run"; id: number; config: HarnessConfig };

export type FromWorker =
  | { type: "ready" }
  | { type: "result"; id: number; output: string }
  | { type: "fatal"; id: number | null; message: string };

/** The part of a Worker the runner uses, so browser and Node workers fit the same runner. */
export interface WorkerPort {
  postMessage(message: ToWorker): void;
  onMessage(handler: (message: FromWorker) => void): void;
  onError(handler: (error: unknown) => void): void;
  terminate(): void;
}

export function fromWebWorker(worker: Worker): WorkerPort {
  return {
    postMessage: (message) => worker.postMessage(message),
    onMessage: (handler) =>
      worker.addEventListener("message", (event: MessageEvent<FromWorker>) => handler(event.data)),
    onError: (handler) => worker.addEventListener("error", (event) => handler(event)),
    terminate: () => worker.terminate(),
  };
}
