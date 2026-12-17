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
        runner: "server",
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

  it("clears the code of a browser pass stored before #6, which the server-pass check lets through", async () => {
    const { db, pg } = await testDatabase();
    // As in production: the old row exists, then 0021 adds the check NOT VALID, which Postgres checks on every update.
    await pg.exec("reset role");
    await pg.exec('alter table code_submissions drop constraint "code_submissions_server_pass_check"');
    await pg.exec(`insert into code_submissions (user_id, item_id, context, runner, code, passed, tests_passed, tests_total)
      values ('${USER_A}', 'p1-ex-001', 'practice', 'browser', 'print(1)', true, 1, 1)`);
    await pg.exec(`alter table code_submissions add constraint "code_submissions_server_pass_check"
      check (not passed or runner = 'server' or code is null) not valid`);
    await pg.exec("set role app_rls");
    await codeSubmissionRepository.record(db, USER_B, {
      itemId: "p1-ex-001",
      context: "practice",
      runner: "server",
      code: "print('mine')",
      results: [{ name: "prints", passed: true }],
    });

    // The old row does not stop the job, and the users after it are purged too.
    expect(await retentionRepository.purge(db, 30, new Date(Date.now() + 40 * DAY))).toEqual({ code: 2 });
    const [old] = await codeSubmissionRepository.listRecent(db, USER_A);
    expect(old).toMatchObject({ code: null, passed: true, runner: "browser" });
  });

  it("refuses a negative or fractional number of days", async () => {
    const { db } = await testDatabase();
    await expect(retentionRepository.purge(db, -1)).rejects.toThrow(/non-negative integer/);
    await expect(retentionRepository.purgeForUser(db, USER_A, 1.5)).rejects.toThrow(/non-negative integer/);
  });
});
