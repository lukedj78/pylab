import { describe, expect, it } from "vitest";
import { codeSubmissionRepository, retentionRepository } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const DAY = 86_400_000;

describe("retention of the learner's code", () => {
  it("clears code older than N days, for every user, and keeps each run's outcome", async () => {
    const { db } = await testDatabase();
    for (const userId of [USER_A, USER_B]) {
      await codeSubmissionRepository.record(db, userId, {
        itemId: "p1-ex-001",
        context: "practice",
        runner: "browser",
        code: "print('mine')",
        results: [{ name: "prints", passed: true }],
        durationMs: 40,
      });
    }

    // Nothing is older than 30 days yet.
    expect(await retentionRepository.purge(db, 30)).toEqual({ code: 0 });

    // Forty days later, everything recorded today is past a 30-day retention; a second run finds nothing left.
    const later = new Date(Date.now() + 40 * DAY);
    expect(await retentionRepository.purge(db, 30, later)).toEqual({ code: 2 });
    expect(await retentionRepository.purge(db, 30, later)).toEqual({ code: 0 });

    const [run] = await codeSubmissionRepository.listRecent(db, USER_A);
    expect(run).toMatchObject({ code: null, passed: true, testsPassed: 1, testsTotal: 1, durationMs: 40 });
  });

  it("refuses a negative or fractional number of days", async () => {
    const { db } = await testDatabase();
    await expect(retentionRepository.purge(db, -1)).rejects.toThrow(/non-negative integer/);
    await expect(retentionRepository.purgeForUser(db, USER_A, 1.5)).rejects.toThrow(/non-negative integer/);
  });
});
