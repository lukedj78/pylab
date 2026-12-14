import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { SpendEntry } from "@pylab/agent-kit";
import type { Caller } from "@pylab/contracts";
import { aiUsageRepository, type Db, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it, vi } from "vitest";
import { budgetState, createAiSpendService, createDatabaseSpendLedger, NotAdminError } from "../src/index.ts";

const LUCA: Caller = { kind: "user", userId: "user-l", email: "Luca@Example.test", name: "Luca" };
const ANNA: Caller = { kind: "user", userId: "user-a", email: "anna@a.test", name: "Anna" };

async function database() {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, {
    migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)),
  });
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const entry = (patch: Partial<SpendEntry> = {}): SpendEntry => ({
  at: new Date("2026-12-10T10:00:00Z"),
  task: "chat",
  provider: "anthropic",
  modelId: "claude-haiku-5-5",
  usage: { inputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 100 },
  usd: 1,
  fallback: false,
  ...patch,
});

const quiet = { info: vi.fn(), error: vi.fn() };

describe("database spend ledger", () => {
  it("writes every call, and every instance reads the same month", async () => {
    const db = await database();
    const now = () => new Date("2026-12-10T12:00:00Z");
    const a = createDatabaseSpendLedger({ db: () => db, now, log: quiet, cacheMs: 0 });
    const b = createDatabaseSpendLedger({ db: () => db, now, log: quiet, cacheMs: 0 });
    await a.record(entry({ usd: 1.25 }));
    await b.record(entry({ usd: 0.5, task: "assess", modelId: "claude-sonnet-5-5" }));
    await b.record(entry({ usd: 2, provider: "gateway", modelId: "anthropic/claude-haiku-5.5", fallback: true }));
    expect(await a.monthToDate("anthropic")).toBeCloseTo(1.75);
    expect(await b.monthToDate("gateway")).toBeCloseTo(2);
    const summary = await a.summary();
    expect(summary).toMatchObject({ month: "2026-12", calls: 3, fallbackCalls: 1 });
    expect(summary.totalUsd).toBeCloseTo(3.75);
    expect(summary.byTask.assess).toBeCloseTo(0.5);
  });

  it("reuses a month's total for a while, adding this instance's own calls to it", async () => {
    const db = await database();
    let t = new Date("2026-12-10T12:00:00Z").getTime();
    const now = () => new Date(t);
    const read = vi.spyOn(aiUsageRepository, "monthTotal");
    const a = createDatabaseSpendLedger({ db: () => db, now, log: quiet, cacheMs: 30_000 });
    const other = createDatabaseSpendLedger({ db: () => db, now, log: quiet });
    expect(await a.monthToDate("anthropic")).toBe(0);
    await a.record(entry({ usd: 1 }));
    await other.record(entry({ usd: 5 }));
    expect(await a.monthToDate("anthropic")).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
    t += 30_000;
    expect(await a.monthToDate("anthropic")).toBe(6);
    expect(read).toHaveBeenCalledTimes(2);
    read.mockRestore();
  });

  it("keeps counting in memory when the database does not answer, and logs it once", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const ledger = createDatabaseSpendLedger({
      db: () => {
        throw new Error("DATABASE_URL is not set");
      },
      now: () => new Date("2026-12-10T12:00:00Z"),
      log,
    });
    await ledger.record(entry({ usd: 3 }));
    await ledger.record(entry({ usd: 4 }));
    expect(await ledger.monthToDate("anthropic")).toBe(7);
    expect((await ledger.summary()).totalUsd).toBe(7);
    expect(log.error).toHaveBeenCalledTimes(1);
  });
});

describe("AI spend page", () => {
  const service = (db: Db, budget = { anthropicMonthlyUsd: 200, warnAt: 0.8 }) =>
    createAiSpendService({
      db,
      canRead: (caller) => caller.userId === LUCA.userId,
      budget: () => budget,
      now: () => new Date("2026-12-11T01:00:00Z"),
      historyMonths: 3,
    });

  it("is for those who may read it only", async () => {
    const db = await database();
    await expect(service(db).overview(LUCA)).resolves.toMatchObject({ month: "2026-12" });
    await expect(service(db).overview(ANNA)).rejects.toBeInstanceOf(NotAdminError);
  });

  it("shows a month by agent, provider and model, against the budget, with the last months", async () => {
    const db = await database();
    const ledger = createDatabaseSpendLedger({ db: () => db, log: quiet });
    await ledger.record(entry({ usd: 120 }));
    await ledger.record(entry({ usd: 45, task: "assess", modelId: "claude-sonnet-5-5" }));
    await ledger.record(entry({ usd: 3, task: "review", provider: "gateway", modelId: "anthropic/claude-haiku-5.5" }));
    await ledger.record(entry({ usd: undefined, task: "generate", modelId: "claude-unknown" }));
    await ledger.record(entry({ at: new Date("2026-11-05T00:00:00Z"), usd: 10 }));

    const o = await service(db).overview(LUCA);
    expect(o.month).toBe("2026-12");
    expect(o.current).toBe(true);
    expect(o.totalUsd).toBeCloseTo(168);
    expect(o.calls).toBe(4);
    expect(o.unpricedCalls).toBe(1);
    expect(o.byTask.map((t) => t.task)).toEqual(["chat", "assess", "review", "generate"]);
    expect(o.byProvider).toEqual([
      { provider: "anthropic", usd: 165, calls: 3 },
      { provider: "gateway", usd: 3, calls: 1 },
    ]);
    expect(o.byModel[0]).toMatchObject({ model: "claude-haiku-5-5", provider: "anthropic", usd: 120 });
    expect(o.budget).toMatchObject({ limitUsd: 200, anthropicUsd: 165, state: "warn" });
    expect(o.budget.share).toBeCloseTo(0.825);
    expect(o.history.map((h) => [h.month, h.totalUsd])).toEqual([
      ["2026-10", 0],
      ["2026-11", 10],
      ["2026-12", 168],
    ]);
    expect(o.months).toEqual(["2026-12", "2026-11", "2026-10"]);

    const november = await service(db).overview(LUCA, "2026-11");
    expect(november).toMatchObject({ month: "2026-11", current: false, totalUsd: 10 });
    expect(november.budget.state).toBe("ok");
    // A future or malformed month falls back to the current one.
    expect((await service(db).overview(LUCA, "2027-01")).month).toBe("2026-12");
    expect((await service(db).overview(LUCA, "2026-13")).month).toBe("2026-12");
  });

  it("names the budget state", () => {
    expect(budgetState(10, { warnAt: 0.8 })).toBe("none");
    expect(budgetState(159.99, { anthropicMonthlyUsd: 200, warnAt: 0.8 })).toBe("ok");
    expect(budgetState(160, { anthropicMonthlyUsd: 200, warnAt: 0.8 })).toBe("warn");
    expect(budgetState(200, { anthropicMonthlyUsd: 200, warnAt: 0.8 })).toBe("over");
  });
});
