import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { getSpendLedger, MemorySpendLedger, setSpendLedger } from "@pylab/agent-kit";
import type * as Curriculum from "@pylab/curriculum";
import { AI_FIXTURE_ITEM } from "@pylab/curriculum";
import { type Db, schema } from "@pylab/db";
import type { RunRequest, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPracticeCode, clientItem } from "../src/index.ts";

/**
 * An exercise of the "Python for AI" track (#231) in practice: the model is simulated from the exercise's recorded
 * responses, so checking it calls no AI provider and spends nothing. No lesson has one yet (A2 is #233), so the first
 * exercise of the path is replaced by the AI fixture here.
 */
const AI_ITEM = "ex-p1-01";
const item = { ...AI_FIXTURE_ITEM, id: AI_ITEM };

vi.mock("@pylab/curriculum", async (importOriginal) => {
  const original = await importOriginal<typeof Curriculum>();
  return {
    ...original,
    getItem: (id: string) => (id === AI_ITEM ? { ...original.AI_FIXTURE_ITEM, id } : original.getItem(id)),
  };
});

const anna = { userId: "user-a" };
const quiet = { error: () => {}, warn: () => {} };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const python = createServerRunner({ client: localProcessClient() });

function spyRunner(): SandboxRunner & { requests: RunRequest[] } {
  const requests: RunRequest[] = [];
  return {
    kind: "local",
    requests,
    async run(request) {
      requests.push(request);
      return python.run(request);
    },
    async dispose() {},
  };
}

afterEach(() => {
  setSpendLedger(undefined);
  vi.restoreAllMocks();
});

describe("an AI exercise in practice", () => {
  it("sends the recordings to the browser, and no hidden test or solution", () => {
    const shown = clientItem(item);
    expect(shown).toMatchObject({ kind: "code_exercise", ai: item.ai, hiddenTests: 1 });
    const text = JSON.stringify(shown);
    for (const test of item.tests.filter((t) => t.hidden)) {
      expect(text).not.toContain(test.stdin?.trim());
      expect(text).not.toContain(test.name);
    }
    expect(text).not.toContain("response.data[");
  });

  it("is graded on the server from the recordings, with no AI provider and no spend", async () => {
    const ledger = new MemorySpendLedger();
    setSpendLedger(ledger);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const logs: string[] = [];
    for (const level of ["log", "info", "warn", "error"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logs.push(args.map(String).join(" "));
      });
    }
    const db = await database();
    const runner = spyRunner();

    const right = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: AI_ITEM, code: item.solution, browser: null },
      { db, runner, log: quiet },
    );
    expect(right).toMatchObject({ passed: true, runner: "server", passedCount: 3, total: 3 });
    expect(runner.requests[0]?.ai).toEqual(item.ai);

    // A prompt the exercise did not record: the model answers nothing, the check fails, nothing is made up.
    const offTask = item.solution.replace("Classify this review", "Summarise this review");
    const wrong = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: AI_ITEM, code: offTask, browser: null },
      { db, runner, log: quiet },
    );
    expect(wrong).toMatchObject({ passed: false, passedCount: 0 });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await getSpendLedger().summary()).calls).toBe(0);
    expect(logs.filter((line) => line.includes("[ai-spend]"))).toEqual([]);
  }, 60_000);
});
