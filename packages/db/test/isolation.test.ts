import { describe, expect, it } from "vitest";
import { codeSubmissionRepository, dailyUsageRepository, profileRepository } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const run = {
  itemId: "p1-ex-001",
  context: "practice" as const,
  runner: "browser" as const,
  code: "def add(a, b):\n    return a + b\n",
  results: [
    { name: "adds two numbers", passed: true },
    { name: "adds negatives", passed: true },
  ],
};

describe("access only for the owning user", () => {
  it("profiles: each user reads only their own", async () => {
    const { db } = await testDatabase();
    await profileRepository.upsert(db, USER_A, { overallBand: "P1", currentPath: "P1_P2" });
    await profileRepository.upsert(db, USER_B, { overallBand: "P3" });
    expect((await profileRepository.get(db, USER_A))?.overallBand).toBe("P1");
    expect((await profileRepository.get(db, USER_B))?.overallBand).toBe("P3");
    const updated = await profileRepository.upsert(db, USER_A, { preferredSessionMinutes: 10 });
    expect(updated).toMatchObject({ overallBand: "P1", currentPath: "P1_P2", preferredSessionMinutes: 10 });
  });

  it("refuses a band or path outside the scale and a session length out of bounds", async () => {
    const { db } = await testDatabase();
    await expect(profileRepository.upsert(db, USER_A, { overallBand: "P9" as never })).rejects.toThrow();
    await expect(profileRepository.upsert(db, USER_A, { currentPath: "P1_P3" as never })).rejects.toThrow();
    await expect(profileRepository.upsert(db, USER_A, { preferredSessionMinutes: 2 })).rejects.toThrow();
  });

  it("code submissions: the verdict comes from the results, and another user sees none of them", async () => {
    const { db } = await testDatabase();
    const passed = await codeSubmissionRepository.record(db, USER_A, run);
    expect(passed).toMatchObject({ passed: true, testsPassed: 2, testsTotal: 2, userId: USER_A });
    const failed = await codeSubmissionRepository.record(db, USER_A, {
      ...run,
      results: [
        { name: "adds two numbers", passed: true },
        { name: "adds negatives", passed: false },
      ],
    });
    expect(failed).toMatchObject({ passed: false, testsPassed: 1, testsTotal: 2 });
    const crashed = await codeSubmissionRepository.record(db, USER_A, { ...run, errorKind: "TimeoutError" });
    expect(crashed.passed).toBe(false);
    const empty = await codeSubmissionRepository.record(db, USER_A, { ...run, results: [] });
    expect(empty.passed).toBe(false);

    expect(await codeSubmissionRepository.listRecent(db, USER_B)).toEqual([]);
    expect(await codeSubmissionRepository.listForItem(db, USER_B, run.itemId)).toEqual([]);
    expect(await codeSubmissionRepository.listForItem(db, USER_A, run.itemId)).toHaveLength(4);
    expect(await codeSubmissionRepository.listForItem(db, USER_A, "other-item")).toEqual([]);
  });

  it("refuses a submission that claims to pass with a failed test, even by hand", async () => {
    const { pg } = await testDatabase();
    await expect(
      pg.transaction(async (tx) => {
        await tx.query(`select set_config('app.user', '${USER_A}', true)`);
        await tx.query(
          `insert into code_submissions (user_id, item_id, context, runner, passed, tests_passed, tests_total)
           values ('${USER_A}', 'x', 'practice', 'browser', true, 1, 2)`,
        );
      }),
    ).rejects.toThrow(/code_submissions_passed_check/);
  });

  it("daily usage is counted per user", async () => {
    const { db } = await testDatabase();
    const at = new Date("2026-12-14T10:00:00Z");
    await dailyUsageRepository.increment(db, USER_A, "hint", at);
    expect(await dailyUsageRepository.increment(db, USER_A, "hint", at)).toBe(2);
    expect(await dailyUsageRepository.increment(db, USER_B, "hint", at)).toBe(1);
  });

  it("outside a user context the application role sees no user-owned rows", async () => {
    const { db, pg } = await testDatabase();
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    await codeSubmissionRepository.record(db, USER_A, run);
    expect((await pg.query("select * from user_profiles")).rows).toHaveLength(0);
    expect((await pg.query("select * from code_submissions")).rows).toHaveLength(0);
  });

  it("refuses a row written for another user, even by hand", async () => {
    const { pg } = await testDatabase();
    await expect(
      pg.transaction(async (tx) => {
        await tx.query(`select set_config('app.user', '${USER_A}', true)`);
        await tx.query(`insert into user_profiles (user_id) values ('${USER_B}')`);
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it("deleting a user removes everything they own", async () => {
    const { db, pg } = await testDatabase();
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    await codeSubmissionRepository.record(db, USER_A, run);
    await pg.query(`delete from "user" where id = '${USER_A}'`);
    expect(await profileRepository.get(db, USER_A)).toBeNull();
    expect(await codeSubmissionRepository.listRecent(db, USER_A)).toEqual([]);
  });
});
