// Measures how long the server takes to confirm a "right" in practice (#205): every reference solution of the item bank,
// one after the other (as one learner would send them), through the same runner production uses. Prints the p50, p95 and
// worst time of a whole confirmation (`durationMs`: the sandbox start, the files, the run) and of the sandbox start alone.
//
// Usage: node packages/curriculum/scripts/items-batch.ts | node packages/sandbox/scripts/measure-confirmation.ts [count]
//   SANDBOX_PROVIDER=local (default)  a local python3: no microVM, so the start is near zero: a floor, not Vercel's time
//   SANDBOX_PROVIDER=vercel           Vercel Sandbox in Frankfurt: VERCEL_TEAM_ID, VERCEL_PROJECT_ID and VERCEL_TOKEN (or
//                                     VERCEL_OIDC_TOKEN from `vercel env pull`). Each sandbox counts against the monthly allowance.
// This script builds its own client, so its sandboxes are not in the app's monthly count (admin page) although the plan
// counts them.
// The report names numbers only, never a program or an output.
import { text } from "node:stream/consumers";
import { localProcessClient } from "../src/server/local-client.ts";
import { createServerRunner } from "../src/server/runner.ts";
import { vercelSandboxClient } from "../src/server/vercel-client.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";
import { batchSchema } from "./batch.ts";

const batch = batchSchema.safeParse(JSON.parse(await text(process.stdin)));
if (!batch.success) {
  console.error("measure-confirmation: stdin is not a batch (items-batch.ts output)");
  process.exit(2);
}
const count = Math.max(1, Number(process.argv[2] ?? 30));
// Spread over the bank, so the sample is not only the first module's tiny programs.
const step = Math.max(1, Math.floor(batch.data.length / count));
const sample = batch.data.filter((_, index) => index % step === 0).slice(0, count);

const provider = process.env.SANDBOX_PROVIDER === "vercel" ? "vercel" : "local";
const base =
  provider === "vercel"
    ? vercelSandboxClient(
        process.env.VERCEL_TEAM_ID && process.env.VERCEL_PROJECT_ID && process.env.VERCEL_TOKEN
          ? {
              teamId: process.env.VERCEL_TEAM_ID,
              projectId: process.env.VERCEL_PROJECT_ID,
              token: process.env.VERCEL_TOKEN,
            }
          : undefined,
      )
    : localProcessClient();
const starts: number[] = [];
const client: typeof base = {
  ...base,
  async create(params, signal) {
    const started = performance.now();
    const sandbox = await base.create(params, signal);
    starts.push(performance.now() - started);
    return sandbox;
  },
};
const runner = createServerRunner({ client, region: "fra1", limits: DEFAULT_LIMITS });

const totals: number[] = [];
let failed = 0;
for (const entry of sample) {
  const result = await runner.run({ code: entry.code, cases: entry.cases, requires: entry.requires });
  totals.push(result.durationMs);
  if (!result.allPassed) failed++;
}
await runner.dispose();

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
};
const line = (name: string, values: number[]) =>
  `${name}: p50 ${Math.round(percentile(values, 50))} ms, p95 ${Math.round(percentile(values, 95))} ms, worst ${Math.round(Math.max(...values))} ms`;
console.log(
  `Confirmation time, ${provider} runner, ${sample.length} runs one after the other (${failed} not all green).`,
);
console.log(line("Whole confirmation (durationMs)", totals));
console.log(line("Sandbox start alone", starts));
