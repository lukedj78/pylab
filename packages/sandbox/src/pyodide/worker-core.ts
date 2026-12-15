import { HARNESS_SOURCE, PYLAB_AI_SOURCE } from "../harness/source.ts";
import type { FromWorker, ToWorker } from "./protocol.ts";

/** The slice of the Pyodide API the worker uses. */
export interface PyodideLike {
  FS: { writeFile(path: string, data: string): void; mkdirTree(path: string): void };
  pyimport(name: string): { run_request(configJson: string): string };
  setStdout(options: { batched: (text: string) => void }): void;
  setStderr(options: { batched: (text: string) => void }): void;
}

const HARNESS_DIR = "/home/pyodide/pylab";

/**
 * Worker-side logic, independent of the worker API so it runs in a browser
 * Web Worker and in a Node worker thread (tests).
 */
export function createWorkerHandler(load: (indexURL?: string) => Promise<PyodideLike>, post: (m: FromWorker) => void) {
  let runRequest: ((configJson: string) => string) | null = null;

  return async (message: ToWorker): Promise<void> => {
    if (message.type === "init") {
      try {
        const pyodide = await load(message.indexURL);
        pyodide.setStdout({ batched: () => {} });
        pyodide.setStderr({ batched: () => {} });
        pyodide.FS.mkdirTree(HARNESS_DIR);
        pyodide.FS.writeFile(`${HARNESS_DIR}/pylab_harness.py`, HARNESS_SOURCE);
        pyodide.FS.writeFile(`${HARNESS_DIR}/pylab_ai.py`, PYLAB_AI_SOURCE);
        const sys = pyodide.pyimport("sys") as unknown as { path: { insert(i: number, p: string): void } };
        sys.path.insert(0, HARNESS_DIR);
        const harness = pyodide.pyimport("pylab_harness");
        runRequest = (configJson) => harness.run_request(configJson);
        post({ type: "ready" });
      } catch (error) {
        post({ type: "fatal", id: null, message: String(error) });
      }
      return;
    }
    if (!runRequest) {
      post({ type: "fatal", id: message.id, message: "worker not initialised" });
      return;
    }
    try {
      post({ type: "result", id: message.id, output: runRequest(JSON.stringify(message.config)) });
    } catch (error) {
      post({ type: "fatal", id: message.id, message: String(error) });
    }
  };
}
