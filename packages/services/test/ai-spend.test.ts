import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { DEFAULT_USD_PER_EUR, eurosToUsd, readUsdPerEur, type SpendEntry, usdToEuros } from "@pylab/agent-kit";
import type { Caller } from "@pylab/contracts";
import { adminAuditRepository, aiUsageRepository, type Db, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it, vi } from "vitest";
import {
  aiCostThresholdUsd,
  aiProjectCapEur,
  aiProjectCapUsd,
  aiSpendDashboard,
  budgetState,
  cleanAiCostThreshold,
  cleanAiProjectCap,
  createAiSpendService,
  createDatabaseSpendLedger,
  DEFAULT_AI_COST_THRESHOLD_USD,
  DEFAULT_AI_PROJECT_CAP_EUR,
  NotAdminError,
  NotAllowedError,
  setAiCostThreshold,
  setAiProjectCap,
} from "../src/index.ts";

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

  it("builds the spend page from the ledger: month, today, per active user, 7 days, by function", async () => {
    const db = await database();
    const now = new Date("2026-12-14T10:00:00Z");
    const ledger = createDatabaseSpendLedger({ db: () => db, log: quiet, now: () => now });
    await ledger.record(entry({ at: new Date("2026-12-14T08:00:00Z"), usd: 1 }));
    await ledger.record(entry({ at: new Date("2026-12-12T08:00:00Z"), usd: 3, task: "generate" }));
    await ledger.record(entry({ at: new Date("2026-12-02T08:00:00Z"), usd: 4, task: "chat" }));
    await ledger.record(entry({ at: new Date("2026-12-03T08:00:00Z"), usd: 2, provider: "gateway", modelId: "g" }));
    await ledger.record(entry({ at: new Date("2026-11-30T08:00:00Z"), usd: 50 }));
    await (db as unknown as { $client: { exec(sql: string): Promise<unknown> } }).$client.exec(`
      insert into "user" (id, name, email, email_verified) values ('u1', 'A', 'a@a.test', true), ('u2', 'B', 'b@a.test', true);
      insert into "session" (id, expires_at, token, user_id, updated_at) values
        ('s1', now() + interval '1 day', 't1', 'u1', '2026-12-05T10:00:00Z'),
        ('s2', now() + interval '1 day', 't2', 'u2', '2026-12-06T10:00:00Z');
    `);

    const page = await aiSpendDashboard(
      { role: "admin" },
      { db, budget: { anthropicMonthlyUsd: 10, warnAt: 0.8 }, now },
    );
    expect(page).toMatchObject({ month: "2026-12", todayCalls: 1, activeUsers: 2, unpricedCalls: 0, monthCalls: 4 });
    expect(page.monthUsd).toBeCloseTo(10);
    expect(page.todayUsd).toBeCloseTo(1);
    expect(page.perActiveUserUsd).toBeCloseTo(5);
    expect(page.days.map((d) => d.usd)).toEqual([0, 0, 0, 0, 3, 0, 1]);
    expect(page.functions.map((f) => [f.task, f.model, f.usd])).toEqual([
      ["chat", "claude-haiku-5-5", 5],
      ["generate", "claude-haiku-5-5", 3],
      ["chat", "g", 2],
      // The AI project is always a row of its own (#236), at zero here.
      ["chat", "", 0],
    ]);
    // Anthropic alone counts against the budget: 8 of 10.
    expect(page.budget).toMatchObject({ limitUsd: 10, anthropicUsd: 8, state: "warn" });
  });

  it("details the page by kind of call and counts the people from the ledger when it has references", async () => {
    const db = await database();
    const now = new Date("2026-12-14T10:00:00Z");
    const ledger = createDatabaseSpendLedger({ db: () => db, log: quiet, now: () => now });
    await ledger.record(entry({ usd: 1, purpose: "hint", userRef: "aaaaaaaaaaaaaaaa" }));
    await ledger.record(entry({ usd: 1, purpose: "hint", userRef: "aaaaaaaaaaaaaaaa" }));
    await ledger.record(entry({ usd: 2, purpose: "traceback_explain", userRef: "bbbbbbbbbbbbbbbb" }));
    await ledger.record(entry({ usd: 4 }));
    const page = await aiSpendDashboard({ role: "admin" }, { db, budget: { warnAt: 0.8 }, now });
    expect(page.functions[0]).toMatchObject({ purpose: null, calls: 1, usd: 4 });
    expect(page.functions.map((f) => [f.purpose, f.calls, f.usd]).sort()).toEqual(
      [
        [null, 1, 4],
        ["traceback_explain", 1, 2],
        ["hint", 2, 2],
        ["ai_project", 0, 0],
      ].sort(),
    );
    expect(page.activeUsers).toBe(2);
    expect(page.perActiveUserUsd).toBeCloseTo(4);
    expect(JSON.stringify(page)).not.toContain("aaaaaaaaaaaaaaaa");
  });

  it("counts the active people from the ledger alone once every call of the month says who asked (#149)", async () => {
    const db = await database();
    const now = new Date("2026-12-14T10:00:00Z");
    const ledger = createDatabaseSpendLedger({ db: () => db, log: quiet, now: () => now });
    await ledger.record(entry({ usd: 1, purpose: "chat_turn", userRef: "aaaaaaaaaaaaaaaa" }));
    await ledger.record(entry({ usd: 2, task: "assess", purpose: "code_review_final", userRef: "aaaaaaaaaaaaaaaa" }));
    await ledger.record(entry({ usd: 1, purpose: "hint", userRef: "bbbbbbbbbbbbbbbb" }));
    // Three people used a session this month, but only two made a call.
    await (db as unknown as { $client: { exec(sql: string): Promise<unknown> } }).$client.exec(`
      insert into "user" (id, name, email, email_verified) values
        ('u1', 'A', 'a@a.test', true), ('u2', 'B', 'b@a.test', true), ('u3', 'C', 'c@a.test', true);
      insert into "session" (id, expires_at, token, user_id, updated_at) values
        ('s1', now() + interval '1 day', 't1', 'u1', '2026-12-05T10:00:00Z'),
        ('s2', now() + interval '1 day', 't2', 'u2', '2026-12-06T10:00:00Z'),
        ('s3', now() + interval '1 day', 't3', 'u3', '2026-12-07T10:00:00Z');
    `);
    const deps = { db, budget: { warnAt: 0.8 }, now };
    const page = await aiSpendDashboard({ role: "admin" }, deps);
    expect(page.activeUsers).toBe(2);
    expect(page.perActiveUserUsd).toBeCloseTo(2);
    expect(page.functions.map((f) => f.purpose).sort()).toEqual([
      "ai_project",
      "chat_turn",
      "code_review_final",
      "hint",
    ]);
    // One call without a person (a row from before) brings the sessions back as the floor.
    await ledger.record(entry({ usd: 1 }));
    expect((await aiSpendDashboard({ role: "admin" }, deps)).activeUsers).toBe(3);
  });

  it("shows the spend page to admins only, and an empty month without dividing by nobody", async () => {
    const db = await database();
    const deps = { db, budget: { warnAt: 0.8 }, now: new Date("2026-12-14T10:00:00Z") };
    await expect(aiSpendDashboard({ role: "editor" }, deps)).rejects.toBeInstanceOf(NotAdminError);
    await expect(aiSpendDashboard({ role: null }, deps)).rejects.toBeInstanceOf(NotAdminError);
    const page = await aiSpendDashboard({ role: "admin" }, deps);
    expect(page).toMatchObject({ monthUsd: 0, monthCalls: 0, perActiveUserUsd: null });
    expect(page.budget.state).toBe("none");
    expect(page.days).toHaveLength(7);
  });
});

describe("AI cost threshold", () => {
  const ADMIN = { userId: "user-l", role: "admin" };

  it("is 1 dollar until an admin sets one", async () => {
    const db = await database();
    expect(await aiCostThresholdUsd(db)).toBe(1);
    expect(DEFAULT_AI_COST_THRESHOLD_USD).toBe(1);
  });

  it("accepts a positive amount in dollars, with a comma too, and nothing else", () => {
    expect(cleanAiCostThreshold("2,5")).toBe(2.5);
    expect(cleanAiCostThreshold(" 0.75 ")).toBe(0.75);
    for (const bad of [
      "",
      "0",
      "-1",
      "abc",
      "1001",
      "NaN",
      null,
      undefined,
      "0.001",
      "1,000",
      "1e2",
      "0x10",
      "2.555",
    ]) {
      expect(cleanAiCostThreshold(bad)).toBeNull();
    }
  });

  it("saves the value and writes who changed it, the value before and the one after, to admin_audit", async () => {
    const db = await database();
    await db.insert(schema.user).values({ id: "user-l", name: "Luca", email: "l@a.test", emailVerified: true });
    expect(await setAiCostThreshold(ADMIN, "2", db)).toBe(2);
    await setAiCostThreshold(ADMIN, "1.5", db);
    expect(await setAiCostThreshold(ADMIN, "3", db)).toBe(3);
    expect(await aiCostThresholdUsd(db)).toBe(3);
    const audit = (await adminAuditRepository.recent(db)).filter((r) => r.action === "set-ai-cost-threshold");
    expect(audit.map((r) => r.detail)).toEqual([
      { from: 1.5, to: 3 },
      { from: 2, to: 1.5 },
      { from: 1, to: 2 },
    ]);
    expect(audit[0]?.actor?.id).toBe("user-l");
  });

  it("refuses a value that is not valid, keeping the old one and writing nothing", async () => {
    const db = await database();
    await expect(setAiCostThreshold(ADMIN, "0", db)).rejects.toBeInstanceOf(RangeError);
    expect(await aiCostThresholdUsd(db)).toBe(1);
    expect(await adminAuditRepository.recent(db)).toEqual([]);
  });

  it("refuses an editor, an author and a plain user", async () => {
    const db = await database();
    for (const role of ["editor", "author", "user", null]) {
      await expect(setAiCostThreshold({ userId: "x", role }, "2", db)).rejects.toBeInstanceOf(NotAllowedError);
    }
    expect(await aiCostThresholdUsd(db)).toBe(1);
  });

  it("is on the dashboard, and flags a cost per active user that reaches it", async () => {
    const db = await database();
    const now = new Date("2026-12-10T12:00:00Z");
    await aiUsageRepository.record(db, {
      at: now,
      task: "chat",
      provider: "anthropic",
      model: "claude-haiku-5-5",
      inputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 1,
      costUsd: 1.2,
      fallback: false,
      purpose: null,
      userRef: "ref-1",
    });
    const page = await aiSpendDashboard({ role: "admin" }, { db, budget: { warnAt: 0.8 }, now });
    expect(page).toMatchObject({ thresholdUsd: 1, activeUsers: 1, overThreshold: true });
    await db.insert(schema.user).values({ id: "user-l", name: "Luca", email: "l@a.test", emailVerified: true });
    await setAiCostThreshold(ADMIN, "5", db);
    const after = await aiSpendDashboard({ role: "admin" }, { db, budget: { warnAt: 0.8 }, now });
    expect(after).toMatchObject({ thresholdUsd: 5, overThreshold: false });
  });
});

describe("AI project cap", () => {
  const ADMIN = { userId: "user-l", role: "admin" };
  const noBudget = { warnAt: 0.8 };

  it("is 1 euro until an admin sets one, and ignores a stored value outside the range", async () => {
    const db = await database();
    expect(DEFAULT_AI_PROJECT_CAP_EUR).toBe(1);
    expect(await aiProjectCapEur(db)).toBe(1);
    await db.insert(schema.user).values({ id: "user-l", name: "Luca", email: "l@a.test", emailVerified: true });
    await setAiProjectCap(ADMIN, "2,5", db);
    expect(await aiProjectCapEur(db)).toBe(2.5);
    await db.update(schema.appSettings).set({ value: 99 });
    expect(await aiProjectCapEur(db)).toBe(1);
  });

  it("accepts 0.10 to 10.00 euros with at most two decimals, a comma too, and nothing else", () => {
    expect(cleanAiProjectCap("0,10")).toBe(0.1);
    expect(cleanAiProjectCap(" 10.00 ")).toBe(10);
    expect(cleanAiProjectCap("1")).toBe(1);
    expect(cleanAiProjectCap(2.25)).toBe(2.25);
    for (const bad of [
      "",
      "0",
      "0.09",
      "10.01",
      "11",
      "-1",
      "abc",
      "NaN",
      "1,000",
      "1e1",
      "0x2",
      "2.555",
      null,
      undefined,
      2.555,
      0.05,
    ]) {
      expect(cleanAiProjectCap(bad)).toBeNull();
    }
  });

  it("saves the value and writes who changed it, the value before and the one after, to admin_audit", async () => {
    const db = await database();
    await db.insert(schema.user).values({ id: "user-l", name: "Luca", email: "l@a.test", emailVerified: true });
    expect(await setAiProjectCap(ADMIN, "2", db)).toBe(2);
    expect(await setAiProjectCap(ADMIN, "0.5", db)).toBe(0.5);
    const audit = (await adminAuditRepository.recent(db)).filter((r) => r.action === "set-ai-project-cap");
    expect(audit.map((r) => r.detail)).toEqual([
      { from: 2, to: 0.5 },
      { from: 1, to: 2 },
    ]);
    expect(audit[0]?.actor?.id).toBe("user-l");
  });

  it("refuses a value outside the range, keeping the old one and writing nothing", async () => {
    const db = await database();
    await expect(setAiProjectCap(ADMIN, "0.05", db)).rejects.toBeInstanceOf(RangeError);
    await expect(setAiProjectCap(ADMIN, "10.5", db)).rejects.toBeInstanceOf(RangeError);
    expect(await aiProjectCapEur(db)).toBe(1);
    expect(await adminAuditRepository.recent(db)).toEqual([]);
  });

  it("refuses an editor, an author and a plain user", async () => {
    const db = await database();
    for (const role of ["editor", "author", "user", null]) {
      await expect(setAiProjectCap({ userId: "x", role }, "2", db)).rejects.toBeInstanceOf(NotAllowedError);
    }
    expect(await aiProjectCapEur(db)).toBe(1);
  });

  it("converts at one documented rate: euros to the ledger's dollars and back", async () => {
    expect(DEFAULT_USD_PER_EUR).toBe(1.15);
    expect(readUsdPerEur({})).toBe(1.15);
    expect(readUsdPerEur({ AI_USD_PER_EUR: "1.2" })).toBe(1.2);
    expect(() => readUsdPerEur({ AI_USD_PER_EUR: "0" })).toThrow(/AI_USD_PER_EUR/);
    expect(eurosToUsd(1, 1.2)).toBe(1.2);
    expect(eurosToUsd(2.5, 1.15)).toBe(2.875);
    expect(usdToEuros(1.15, 1.15)).toBeCloseTo(1, 10);
    const db = await database();
    expect(await aiProjectCapUsd(db, 1.2)).toBe(1.2);
  });

  it("shows the AI project as a function of its own on the dashboard, at zero too", async () => {
    const db = await database();
    const now = new Date("2026-12-10T12:00:00Z");
    const record = (purpose: string | null, costUsd: number) =>
      aiUsageRepository.record(db, {
        at: now,
        task: "chat",
        provider: "anthropic",
        model: "claude-haiku-5-5",
        inputTokens: 1,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 1,
        costUsd,
        fallback: false,
        purpose,
        userRef: "ref-1",
      });
    await record("hint", 0.5);
    const zero = await aiSpendDashboard({ role: "admin" }, { db, budget: noBudget, now, usdPerEur: 1.25 });
    expect(zero).toMatchObject({ projectCapEur: 1, projectCapUsd: 1.25, usdPerEur: 1.25 });
    expect(zero.project).toEqual({ calls: 0, usd: 0, eur: 0 });
    expect(zero.functions.find((f) => f.purpose === "ai_project")).toMatchObject({ calls: 0, usd: 0 });

    await record("ai_project", 0.25);
    const used = await aiSpendDashboard({ role: "admin" }, { db, budget: noBudget, now, usdPerEur: 1.25 });
    expect(used.project).toEqual({ calls: 1, usd: 0.25, eur: 0.2 });
    expect(used.functions.filter((f) => f.purpose === "ai_project")).toHaveLength(1);
    expect(used.functions.find((f) => f.purpose === "ai_project")).toMatchObject({ calls: 1, usd: 0.25 });
  });
});
