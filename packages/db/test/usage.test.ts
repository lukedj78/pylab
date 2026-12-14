import { describe, expect, it } from "vitest";
import { dailyUsageRepository, usageDay } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

describe("daily usage", () => {
  it("counts per person, kind and UTC day, and each person sees only their own counts", async () => {
    const { db } = await testDatabase();
    const at = new Date("2026-12-11T23:30:00Z");
    expect(await dailyUsageRepository.increment(db, USER_A, "tutor_message", at)).toBe(1);
    expect(await dailyUsageRepository.increment(db, USER_A, "tutor_message", at)).toBe(2);
    expect(await dailyUsageRepository.increment(db, USER_A, "writing_correction", at)).toBe(1);
    expect(await dailyUsageRepository.get(db, USER_A, "tutor_message", at)).toBe(2);
    expect(await dailyUsageRepository.get(db, USER_B, "tutor_message", at)).toBe(0);
    const nextDay = new Date("2026-12-12T00:10:00Z");
    expect(await dailyUsageRepository.get(db, USER_A, "tutor_message", nextDay)).toBe(0);
    expect(await dailyUsageRepository.increment(db, USER_A, "tutor_message", nextDay)).toBe(1);
  });

  it("names the day in UTC", () => {
    expect(usageDay(new Date("2026-12-11T23:59:59Z"))).toBe("2026-12-11");
  });

  it("counts two requests at once without losing one", async () => {
    const { db } = await testDatabase();
    const at = new Date("2026-12-11T10:00:00Z");
    await Promise.all([1, 2, 3].map(() => dailyUsageRepository.increment(db, USER_A, "placement_score", at)));
    expect(await dailyUsageRepository.get(db, USER_A, "placement_score", at)).toBe(3);
  });
});
