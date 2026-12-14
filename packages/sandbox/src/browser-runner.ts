// The browser's half alone (no server client, no node: imports), for client bundles: the Pyodide runner and the
// worker port. `./browser` re-exports these together with the server pieces, for tests and tooling.
export { fromWebWorker, type WorkerPort } from "./pyodide/protocol.ts";
export { createPyodideRunner, PYODIDE_CDN, type PyodideRunnerOptions } from "./pyodide/runner.ts";
