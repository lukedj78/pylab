import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type * as Curriculum from "@pylab/curriculum";
import { getItem } from "@pylab/curriculum";
import { codeSubmissionRepository, type Db, schema } from "@pylab/db";
import type { RunRequest, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it, vi } from "vitest";
import { checkPracticeCode, clientItem, DailyLimitError } from "../src/index.ts";

/**
 * A server-only item (#163): async and threaded code does not run in Pyodide, so "Check" always goes to the server
 * sandbox. No lesson of P1–P3 needs it yet, so the first exercise of the path is marked server-only here.
 */
const SERVER_ITEM = "ex-p1-01";

vi.mock("@pylab/curriculum", async (importOriginal) => {
  const original = await importOriginal<typeof Curriculum>();
  return {
    ...original,
    getItem: (id: string) => {
      const item = original.getItem(id);
      return item && id === SERVER_ITEM ? { ...item, runner: "server" } : item;
    },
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

/** The item's reference solution, run inside an asyncio event loop: same output, but only the server can run it. */
function asyncSolution(): string {
  const item = getItem(SERVER_ITEM);
  if (item?.kind !== "code_exercise") throw new Error(`${SERVER_ITEM} is not a code exercise`);
  const body = item.solution
    .trimEnd()
    .split("\n")
    .map((line) => `    ${line}`)
    .join("\n");
  return `import asyncio\n\nasync def main():\n    await asyncio.sleep(0)\n${body}\n\nasyncio.run(main())\n`;
}

describe("a server-only item", () => {
  it("tells the browser to run it on the server", () => {
    const server = getItem(SERVER_ITEM);
    const other = getItem("ex-p1-02");
    if (!server || !other) throw new Error("missing items");
    expect(clientItem(server)).toMatchObject({ serverOnly: true });
    expect(clientItem(other)).toMatchObject({ serverOnly: false });
  });

  it("is graded on the server even when the browser reports a run, and the submission says so", async () => {
    const db = await database();
    const runner = spyRunner();
    const item = getItem(SERVER_ITEM);
    if (item?.kind !== "code_exercise") throw new Error("missing item");
    // A browser that claims every test passed for code that prints nothing: the server must not believe it.
    const forged = { results: item.tests.map((test) => ({ name: test.name, passed: true })), errorKind: null };
    const wrong = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: SERVER_ITEM, code: "pass", browser: forged },
      { db, runner, log: quiet },
    );
    expect(wrong).toMatchObject({ passed: false, runner: "server" });
    expect(runner.requests).toHaveLength(1);

    const right = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: SERVER_ITEM, code: asyncSolution(), browser: null },
      { db, runner, log: quiet },
    );
    expect(right).toMatchObject({ passed: true, runner: "server" });
    const rows = await codeSubmissionRepository.listRecent(db, anna.userId);
    expect(rows.map((row) => row.runner)).toEqual(["server", "server"]);
  }, 60_000);

  it("counts every check against the daily server-run cap", async () => {
    const db = await database();
    const env = { AI_DAILY_LIMIT_SERVER_RUN: "1" };
    const input = { lessonId: "p1-m1-l1", itemId: SERVER_ITEM, code: asyncSolution(), browser: null };
    await checkPracticeCode(anna, input, { db, runner: spyRunner(), env, log: quiet });
    await expect(checkPracticeCode(anna, input, { db, runner: spyRunner(), env, log: quiet })).rejects.toBeInstanceOf(
      DailyLimitError,
    );
  }, 60_000);
});
