import { describe, expect, it } from "vitest";
import {
  codeSubmissionRepository,
  hintRepository,
  itemAnswerRepository,
  lessonProgressRepository,
  practiceHistoryRepository,
} from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const at = (iso: string) => new Date(iso);

describe("lesson progress", () => {
  it("opens a lesson once, moves forward only and keeps the first completion", async () => {
    const { db } = await testDatabase();
    const opened = await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 0, false, at("2026-12-14T09:00:00Z"));
    expect(opened).toMatchObject({ step: 0, completedAt: null, solutionShown: [] });
    await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 3);
    const back = await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 1);
    expect(back.step).toBe(3);
    const done = await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 5, true, at("2026-12-14T09:10:00Z"));
    expect(done.completedAt).toEqual(at("2026-12-14T09:10:00Z"));
    const again = await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 5, true, at("2026-12-15T09:10:00Z"));
    expect(again.completedAt).toEqual(at("2026-12-14T09:10:00Z"));
    expect(again.startedAt).toEqual(at("2026-12-14T09:00:00Z"));
    await expect(lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", -1)).rejects.toThrow();
  });

  it("records a shown solution once per item", async () => {
    const { db } = await testDatabase();
    await lessonProgressRepository.markSolutionShown(db, USER_A, "p1-m1-l1", "ex-p1-01");
    await lessonProgressRepository.markSolutionShown(db, USER_A, "p1-m1-l1", "ex-p1-01");
    const row = await lessonProgressRepository.markSolutionShown(db, USER_A, "p1-m1-l1", "bug-p1-01");
    expect(row.solutionShown).toEqual(["ex-p1-01", "bug-p1-01"]);
  });

  it("counts hints per item, never past three", async () => {
    const { db } = await testDatabase();
    expect(await hintRepository.next(db, USER_A, "p1-m1-l1", "ex-p1-01")).toBe(1);
    expect(await hintRepository.next(db, USER_A, "p1-m1-l1", "ex-p1-01")).toBe(2);
    expect(await hintRepository.next(db, USER_A, "p1-m1-l1", "bug-p1-01")).toBe(1);
    expect(await hintRepository.next(db, USER_A, "p1-m1-l1", "ex-p1-01")).toBe(3);
    expect(await hintRepository.next(db, USER_A, "p1-m1-l1", "ex-p1-01")).toBe(3);
    expect((await lessonProgressRepository.get(db, USER_A, "p1-m1-l1"))?.hints).toEqual({
      "ex-p1-01": 3,
      "bug-p1-01": 1,
    });
    expect(await hintRepository.next(db, USER_B, "p1-m1-l1", "ex-p1-01")).toBe(1);
  });

  it("another user sees none of it", async () => {
    const { db } = await testDatabase();
    await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 2);
    await itemAnswerRepository.record(db, USER_A, {
      itemId: "mc-p1-01",
      context: "practice",
      choice: 2,
      correct: true,
    });
    expect(await lessonProgressRepository.list(db, USER_B)).toEqual([]);
    expect(await lessonProgressRepository.get(db, USER_B, "p1-m1-l1")).toBeNull();
    expect(await practiceHistoryRepository.outcomesSince(db, USER_B, at("2000-01-01T00:00:00Z"))).toEqual([]);
    expect(await practiceHistoryRepository.lastCompleted(db, USER_B)).toBeNull();
  });
});

describe("practice history", () => {
  it("a pass stored from a browser report before #6 does not solve an item", async () => {
    const { db, pg } = await testDatabase();
    // The constraint only covers new rows: lift it to write the kind of row older versions stored.
    await pg.exec("reset role");
    await pg.exec('alter table code_submissions drop constraint "code_submissions_server_pass_check"');
    await pg.exec(`insert into code_submissions (user_id, item_id, context, runner, passed, tests_passed, tests_total)
      values ('${USER_A}', 'ex-p1-01', 'practice', 'browser', true, 1, 1)`);
    await pg.exec("set role app_rls");
    const status = await practiceHistoryRepository.itemStatus(db, USER_A, ["ex-p1-01"]);
    expect(status.passed.size).toBe(0);
    const outcomes = await practiceHistoryRepository.outcomesSince(db, USER_A, at("2000-01-01T00:00:00Z"));
    expect(outcomes.map((o) => [o.itemId, o.passed, o.verified])).toEqual([["ex-p1-01", true, false]]);
  });

  it("merges code runs and closed answers, oldest first, and finds the last finished lesson", async () => {
    const { db, pg } = await testDatabase();
    await itemAnswerRepository.record(db, USER_A, {
      itemId: "mc-p1-01",
      context: "practice",
      choice: 1,
      correct: false,
    });
    // A browser report is never a pass, even with every test green: only the server's run can be.
    const reported = await codeSubmissionRepository.record(db, USER_A, {
      itemId: "ex-p1-01",
      context: "practice",
      runner: "browser",
      code: "print('Hello')",
      results: [{ name: "prints_two_lines", passed: true }],
    });
    expect(reported).toMatchObject({ passed: false, runner: "browser" });
    // And the database refuses a browser pass written by hand.
    await expect(
      pg.transaction(async (tx) => {
        await tx.query(`select set_config('app.user', '${USER_A}', true)`);
        await tx.query(
          `insert into code_submissions (user_id, item_id, context, runner, code, passed, tests_passed, tests_total)
           values ('${USER_A}', 'ex-p1-01', 'practice', 'browser', 'print(1)', true, 1, 1)`,
        );
      }),
    ).rejects.toThrow(/code_submissions_server_pass_check/);
    await codeSubmissionRepository.record(db, USER_A, {
      itemId: "ex-p1-01",
      context: "practice",
      runner: "server",
      code: "print('Hello')",
      results: [{ name: "prints_two_lines", passed: true }],
    });
    // Every test green but a required construct missing (an item's requires): not a pass.
    const missing = await codeSubmissionRepository.record(db, USER_A, {
      itemId: "ex-p2-24",
      context: "practice",
      runner: "server",
      code: "print('Day 1')\nprint(input())",
      results: [{ name: "second_day", passed: true }],
      missing: ["append_mode"],
    });
    expect(missing).toMatchObject({ passed: false, testsPassed: 1, testsTotal: 1 });
    const outcomes = await practiceHistoryRepository.outcomesSince(db, USER_A, at("2000-01-01T00:00:00Z"));
    expect(outcomes.map((o) => [o.itemId, o.passed, o.verified])).toEqual([
      ["mc-p1-01", false, true],
      ["ex-p1-01", false, false],
      ["ex-p1-01", true, true],
      ["ex-p2-24", false, true],
    ]);
    await lessonProgressRepository.advance(db, USER_A, "p1-m1-l1", 5, true, at("2026-12-10T09:00:00Z"));
    await lessonProgressRepository.advance(db, USER_A, "p1-m1-l2", 5, true, at("2026-12-11T09:00:00Z"));
    await lessonProgressRepository.advance(db, USER_A, "p1-m1-l3", 2);
    expect((await practiceHistoryRepository.lastCompleted(db, USER_A))?.lessonId).toBe("p1-m1-l2");
    const status = await practiceHistoryRepository.itemStatus(db, USER_A, ["mc-p1-01", "ex-p1-01", "bug-p1-01"]);
    expect([...status.passed]).toEqual(["ex-p1-01"]);
    expect([...status.answered]).toEqual(["mc-p1-01"]);
    expect((await practiceHistoryRepository.itemStatus(db, USER_A, [])).passed.size).toBe(0);
  });

  it("refuses an answer outside the four options and never lets the app rewrite one", async () => {
    const { db, pg } = await testDatabase();
    await expect(
      itemAnswerRepository.record(db, USER_A, { itemId: "mc-p1-01", context: "practice", choice: 4, correct: true }),
    ).rejects.toThrow();
    await expect(
      pg.transaction(async (tx) => {
        await tx.query(`select set_config('app.user', '${USER_A}', true)`);
        await tx.query(`update item_answers set correct = true`);
      }),
    ).rejects.toThrow(/permission denied/);
  });
});
