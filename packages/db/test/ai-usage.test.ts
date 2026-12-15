import { describe, expect, it } from "vitest";
import { aiUsageRepository } from "../src/index.ts";
import { testDatabase } from "./db.ts";

const call = (at: string, patch: Partial<Parameters<typeof aiUsageRepository.record>[1]> = {}) => ({
  at: new Date(at),
  task: "chat",
  provider: "anthropic",
  model: "claude-haiku-5-5",
  inputTokens: 1000,
  outputTokens: 200,
  costUsd: 0.0002,
  ...patch,
});

describe("AI spend ledger", () => {
  it("sums a month per provider and in all, and leaves other months out", async () => {
    const { db } = await testDatabase();
    await aiUsageRepository.record(db, call("2026-12-01T00:00:00Z", { costUsd: 1.5 }));
    await aiUsageRepository.record(db, call("2026-12-31T23:59:59Z", { costUsd: 0.25 }));
    await aiUsageRepository.record(
      db,
      call("2026-12-10T10:00:00Z", { provider: "gateway", costUsd: 2, fallback: true }),
    );
    await aiUsageRepository.record(db, call("2026-11-30T23:59:59Z", { costUsd: 9 }));
    await aiUsageRepository.record(db, call("2027-01-01T00:00:00Z", { costUsd: 9 }));

    const at = new Date("2026-12-15T12:00:00Z");
    expect(await aiUsageRepository.monthTotal(db, { at, provider: "anthropic" })).toBeCloseTo(1.75);
    expect(await aiUsageRepository.monthTotal(db, { at, provider: "gateway" })).toBeCloseTo(2);
    expect(await aiUsageRepository.monthTotal(db, { at })).toBeCloseTo(3.75);
    expect(await aiUsageRepository.monthTotal(db, { at: new Date("2026-10-05T00:00:00Z") })).toBe(0);
  });

  it("breaks a month down by task, provider and model, most expensive first", async () => {
    const { db } = await testDatabase();
    await aiUsageRepository.record(db, call("2026-12-02T00:00:00Z", { costUsd: 0.1 }));
    await aiUsageRepository.record(db, call("2026-12-03T00:00:00Z", { costUsd: 0.2 }));
    await aiUsageRepository.record(
      db,
      call("2026-12-03T00:00:00Z", { task: "assess", model: "claude-sonnet-5-5", costUsd: 0.9 }),
    );
    await aiUsageRepository.record(
      db,
      call("2026-12-04T00:00:00Z", { task: "generate", provider: "gateway", model: "openai/x", costUsd: null }),
    );

    const rows = await aiUsageRepository.monthBreakdown(db, new Date("2026-12-20T00:00:00Z"));
    expect(rows.map((r) => [r.task, r.provider, r.model, Number(r.usd.toFixed(4)), r.calls])).toEqual([
      ["assess", "anthropic", "claude-sonnet-5-5", 0.9, 1],
      ["chat", "anthropic", "claude-haiku-5-5", 0.3, 2],
      ["generate", "gateway", "openai/x", 0, 1],
    ]);
    expect(rows.find((r) => r.task === "generate")?.unpricedCalls).toBe(1);
    expect(rows.find((r) => r.task === "chat")).toMatchObject({ inputTokens: 2000, outputTokens: 400 });
  });

  it("lists the last months per provider, oldest first", async () => {
    const { db } = await testDatabase();
    await aiUsageRepository.record(db, call("2026-07-31T00:00:00Z", { costUsd: 5 }));
    await aiUsageRepository.record(db, call("2026-10-15T00:00:00Z", { costUsd: 1 }));
    await aiUsageRepository.record(db, call("2026-12-01T00:00:00Z", { costUsd: 2 }));
    await aiUsageRepository.record(db, call("2026-12-01T00:00:00Z", { provider: "gateway", costUsd: 3 }));

    const rows = await aiUsageRepository.monthlyTotals(db, { months: 3, at: new Date("2026-12-11T00:00:00Z") });
    expect(rows.map((r) => [r.month, r.provider, r.usd, r.calls])).toEqual([
      ["2026-10", "anthropic", 1, 1],
      ["2026-12", "anthropic", 2, 1],
      ["2026-12", "gateway", 3, 1],
    ]);
  });

  it("is append-only for the application role", async () => {
    const { pg, db } = await testDatabase();
    await aiUsageRepository.record(db, call("2026-12-02T00:00:00Z"));
    await expect(pg.query("update ai_usage set cost_usd = 0")).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from ai_usage")).rejects.toThrow(/permission denied/);
    const { rows } = await pg.query("select count(*)::int as n from ai_usage");
    expect(rows).toEqual([{ n: 1 }]);
  });

  it("sums the last days of UTC, every day present, the same rows as the month", async () => {
    const { db } = await testDatabase();
    await aiUsageRepository.record(db, call("2026-12-08T23:59:59Z", { costUsd: 1 }));
    await aiUsageRepository.record(db, call("2026-12-10T00:00:00Z", { costUsd: 0.5 }));
    await aiUsageRepository.record(db, call("2026-12-10T12:00:00Z", { costUsd: 0.25, provider: "gateway" }));
    await aiUsageRepository.record(db, call("2026-12-14T08:00:00Z", { costUsd: 2 }));
    await aiUsageRepository.record(db, call("2026-12-07T23:59:59Z", { costUsd: 9 }));
    await aiUsageRepository.record(db, call("2026-12-15T00:00:00Z", { costUsd: 9 }));

    const days = await aiUsageRepository.dailyTotals(db, { days: 7, at: new Date("2026-12-14T20:00:00Z") });
    expect(days.map((d) => d.day)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
    ]);
    expect(days.map((d) => d.usd)).toEqual([1, 0, 0.75, 0, 0, 0, 2]);
    expect(days.map((d) => d.calls)).toEqual([1, 0, 2, 0, 0, 0, 1]);
  });

  it("keeps the kind of call and counts distinct people by their reference, not by id", async () => {
    const { db } = await testDatabase();
    await aiUsageRepository.record(db, call("2026-12-02T00:00:00Z", { purpose: "hint", userRef: "aaaaaaaaaaaaaaaa" }));
    await aiUsageRepository.record(db, call("2026-12-03T00:00:00Z", { purpose: "hint", userRef: "aaaaaaaaaaaaaaaa" }));
    await aiUsageRepository.record(
      db,
      call("2026-12-04T00:00:00Z", { purpose: "traceback_explain", userRef: "bbbbbbbbbbbbbbbb" }),
    );
    await aiUsageRepository.record(db, call("2026-12-05T00:00:00Z"));
    await aiUsageRepository.record(db, call("2026-11-05T00:00:00Z", { userRef: "cccccccccccccccc" }));

    const at = new Date("2026-12-15T00:00:00Z");
    const groups = await aiUsageRepository.monthBreakdown(db, at);
    expect(groups.map((g) => [g.purpose, g.calls, g.anonymousCalls]).sort()).toEqual(
      [
        ["hint", 2, 0],
        ["traceback_explain", 1, 0],
        [null, 1, 1],
      ].sort(),
    );
    expect(await aiUsageRepository.distinctUsersInMonth(db, at)).toBe(2);
    expect(await aiUsageRepository.distinctUsersInMonth(db, new Date("2026-10-01T00:00:00Z"))).toBe(0);
  });
});
