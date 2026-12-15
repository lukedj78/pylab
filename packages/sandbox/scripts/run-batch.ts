// Runs a batch of programs (JSON on stdin, see batch.ts) on both runners behind the SandboxRunner port and fails when
// any entry does not pass every test on every runner. The report, on stdout and in the GitHub job summary, names ids
// and numbers only.
//
// Usage: node packages/curriculum/scripts/items-batch.ts | node packages/sandbox/scripts/run-batch.ts
//
// The server runner uses the local client: the same harness and limits (5 s, 128 MB) as Vercel Sandbox, without the
// microVM, so CI needs no credentials. The Pyodide runner boots Pyodide in a Node worker thread, as the tests do.
import { appendFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { createPyodideRunner } from "../src/pyodide/runner.ts";
import { localProcessClient } from "../src/server/local-client.ts";
import { createServerRunner } from "../src/server/runner.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";
import { nodePyodideWorker } from "../test/support/node-worker-port.ts";
import { batchSchema, formatReport, runBatch } from "./batch.ts";

const input = await text(process.stdin);
let parsed: unknown;
try {
  parsed = JSON.parse(input);
} catch {
  console.error("run-batch: stdin is not JSON (did the producer fail?)");
  process.exit(2);
}
const batch = batchSchema.safeParse(parsed);
if (!batch.success) {
  // The issue paths only: their messages could quote the input.
  console.error(`run-batch: invalid batch at ${batch.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  process.exit(2);
}

const pyodide = createPyodideRunner({
  createWorker: nodePyodideWorker,
  limits: DEFAULT_LIMITS,
  // CI runs on a shared Mac that can be swapping: the default 60 s boot is too tight there.
  bootTimeoutMs: 120_000,
});
const server = createServerRunner({ client: localProcessClient(), limits: DEFAULT_LIMITS });
try {
  await pyodide.warmup();
  const outcome = await runBatch(batch.data, [pyodide, server]);
  const report = formatReport(outcome);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  process.exitCode = outcome.failures.length > 0 ? 1 : 0;
} finally {
  await pyodide.dispose();
  await server.dispose();
}
