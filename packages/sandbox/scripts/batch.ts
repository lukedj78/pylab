import { aiRecordingsSchema } from "@pylab/contracts";
import { z } from "zod";
import type { RunResult, SandboxRunner } from "../src/types.ts";

/**
 * A batch of programs that must pass their output tests on every runner: the eval of the item bank's reference
 * solutions (packages/curriculum/scripts/items-batch.ts). The program text and the expected outputs stay in memory:
 * the report names ids, runners, statuses and counts, never what a program prints or what it was meant to print.
 */
export const batchSchema = z
  .array(
    z.object({
      id: z.string().min(1),
      /** What the report groups by: the module of an item. */
      group: z.string().min(1),
      code: z.string(),
      cases: z
        .array(z.object({ name: z.string().min(1), stdin: z.string().optional(), stdout: z.string() }))
        .min(1)
        .max(50),
      /** Constructs the program must use (the item's `requires`), enforced as for a learner. */
      requires: z.array(z.string()).optional(),
      /** The simulated model's recorded responses (an AI exercise's `ai`), as the learner's run gets them. */
      ai: aiRecordingsSchema.optional(),
      /**
       * Graded on the server sandbox only (the placement and exam banks): not run in Pyodide, which has no threads and
       * runs its own event loop. Practice items run on both.
       */
      serverOnly: z.boolean().optional(),
    }),
  )
  .min(1);
export type Batch = z.infer<typeof batchSchema>;

export interface BatchFailure {
  readonly id: string;
  readonly group: string;
  readonly runner: string;
  /**
   * What went wrong: `wrong output`, `error (ExceptionClass)`, `missing (construct, ...)`, `timeout`, `memory` or
   * `crashed`.
   */
  readonly status: string;
  readonly passed: number;
  readonly total: number;
}

export interface BatchOutcome {
  readonly runners: readonly string[];
  /** Per group, in first-seen order: how many entries passed on every runner, out of how many. */
  readonly groups: readonly { group: string; entries: number; passed: number }[];
  readonly failures: readonly BatchFailure[];
  readonly durationMs: Readonly<Record<string, number>>;
}

async function pool<T>(items: readonly T[], concurrency: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await work(item);
    }
  });
  await Promise.all(lanes);
}

function failureOf(entry: Batch[number], runner: string, result: RunResult): BatchFailure | null {
  if (result.allPassed) return null;
  const passed = result.tests.filter((test) => test.passed).length;
  // Exception class names only: messages can quote the program or its input.
  const errorType = result.error?.type ?? result.tests.find((test) => !test.passed && test.errorType)?.errorType;
  const allTestsPassed = result.tests.length > 0 && passed === result.tests.length;
  const status =
    result.status === "ok" || result.status === "error"
      ? errorType
        ? `error (${errorType})`
        : allTestsPassed && result.missing.length > 0
          ? `missing (${result.missing.join(", ")})`
          : "wrong output"
      : result.status;
  return { id: entry.id, group: entry.group, runner, status, passed, total: entry.cases.length };
}

/**
 * Runs every entry on every runner. `concurrency` applies per runner; a runner that queues its own runs (Pyodide, one
 * worker) simply takes them one at a time. A runner that throws counts as a failure of that entry, not of the batch.
 */
export async function runBatch(
  batch: Batch,
  runners: readonly SandboxRunner[],
  options: { concurrency?: number } = {},
): Promise<BatchOutcome> {
  const failures: BatchFailure[] = [];
  const durationMs: Record<string, number> = {};
  for (const runner of runners) {
    const started = performance.now();
    const entries = runner.kind === "pyodide" ? batch.filter((entry) => !entry.serverOnly) : batch;
    await pool(entries, options.concurrency ?? 4, async (entry) => {
      try {
        const result = await runner.run({
          code: entry.code,
          cases: entry.cases,
          requires: entry.requires,
          ai: entry.ai,
        });
        const failure = failureOf(entry, runner.kind, result);
        if (failure) failures.push(failure);
      } catch (error) {
        const status = `crashed (${error instanceof Error ? error.name : "unknown"})`;
        failures.push({
          id: entry.id,
          group: entry.group,
          runner: runner.kind,
          status,
          passed: 0,
          total: entry.cases.length,
        });
      }
    });
    durationMs[runner.kind] = Math.round(performance.now() - started);
  }
  const order = batch.map((entry) => entry.id);
  failures.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id) || a.runner.localeCompare(b.runner));
  const failed = new Set(failures.map((failure) => failure.id));
  const groups: { group: string; entries: number; passed: number }[] = [];
  for (const entry of batch) {
    let row = groups.find((g) => g.group === entry.group);
    if (!row) {
      row = { group: entry.group, entries: 0, passed: 0 };
      groups.push(row);
    }
    row.entries++;
    if (!failed.has(entry.id)) row.passed++;
  }
  return { runners: runners.map((runner) => runner.kind), groups, failures, durationMs };
}

/** The report as Markdown, for the console and the job summary: ids and numbers only. */
export function formatReport(outcome: BatchOutcome, title = "Reference solutions"): string {
  const runners = outcome.runners.join(" + ");
  const total = outcome.groups.reduce((n, g) => n + g.entries, 0);
  const passed = outcome.groups.reduce((n, g) => n + g.passed, 0);
  const lines = [
    `### ${title}: ${passed}/${total} pass on ${runners}`,
    "",
    "| Module | Items | Pass | Fail |",
    "| --- | --- | --- | --- |",
    ...outcome.groups.map((g) => `| ${g.group} | ${g.entries} | ${g.passed} | ${g.entries - g.passed} |`),
    `| **Total** | ${total} | ${passed} | ${total - passed} |`,
    "",
    `Time: ${outcome.runners.map((runner) => `${runner} ${((outcome.durationMs[runner] ?? 0) / 1000).toFixed(2)} s`).join(", ")}.`,
  ];
  if (outcome.failures.length > 0) {
    lines.push(
      "",
      "| Failing item | Module | Runner | Status | Tests passed |",
      "| --- | --- | --- | --- | --- |",
      ...outcome.failures.map((f) => `| ${f.id} | ${f.group} | ${f.runner} | ${f.status} | ${f.passed}/${f.total} |`),
    );
  }
  return lines.join("\n");
}
