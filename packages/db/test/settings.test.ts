import { describe, expect, it } from "vitest";
import { contentCheckRepository, settingsRepository } from "../src/index.ts";
import { testDatabase, USER_A } from "./db.ts";

describe("app settings", () => {
  it("has no value for a key that was never set", async () => {
    const { db } = await testDatabase();
    expect(await settingsRepository.get(db, "ai_cost_threshold_usd")).toBeUndefined();
  });

  it("stores a value, replaces it, and keeps who changed it", async () => {
    const { db, pg } = await testDatabase();
    await settingsRepository.set(db, "ai_cost_threshold_usd", 2.5, USER_A);
    await settingsRepository.set(db, "ai_cost_threshold_usd", 3, USER_A);
    expect(await settingsRepository.get(db, "ai_cost_threshold_usd")).toBe(3);
    const { rows } = await pg.query("select updated_by from app_settings");
    expect(rows).toEqual([{ updated_by: USER_A }]);
  });

  it("cannot be deleted by the application role", async () => {
    const { db, pg } = await testDatabase();
    await settingsRepository.set(db, "k", 1, null);
    await expect(pg.query("delete from app_settings")).rejects.toThrow(/permission denied/);
  });

  it("keeps the outcome of content checks append-only", async () => {
    const { db, pg } = await testDatabase();
    await contentCheckRepository.record(db, {
      release: 1,
      source: "manual",
      scope: "full",
      ok: false,
      runs: 3,
      scanned: 1,
      problems: [{ id: "ex-p1-01", check: "reference_passes", detail: "1 of 2 passed" }],
    });
    expect(await contentCheckRepository.latestFull(db)).toMatchObject({ release: 1, ok: false });
    expect(await contentCheckRepository.latest(db)).toMatchObject({ scope: "full" });
    await expect(pg.query("update content_check_runs set ok = true")).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from content_check_runs")).rejects.toThrow(/permission denied/);
  });
});
