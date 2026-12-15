import { describe, expect, it } from "vitest";
import { ExamConflictError, examRepository, profileRepository } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const P1 = { band: "P1" as const, version: 2, rulesVersion: "2026-12-14.1", carried: [] };

describe("exam attempts", () => {
  it("keeps one open attempt per learner, fixed when it starts", async () => {
    const { db } = await testDatabase();
    const first = await examRepository.start(db, USER_A, { ...P1, carried: ["debug"] });
    expect(first.created).toBe(true);
    expect(first.attempt).toMatchObject({
      userId: USER_A,
      band: "P1",
      version: 2,
      carried: ["debug"],
      finishedAt: null,
    });
    const again = await examRepository.start(db, USER_A, { ...P1, version: 3 });
    expect(again).toMatchObject({ created: false, attempt: { id: first.attempt.id, version: 2 } });
    expect(await examRepository.open(db, USER_B)).toBeNull();

    const grade = { promoted: false, passedNow: ["concepts" as const], verdict: { concepts: { passed: true } } };
    const done = await examRepository.finish(db, USER_A, first.attempt.id, grade, new Date("2026-12-14T10:00:00Z"));
    expect(done).toMatchObject({ promoted: false, passedNow: ["concepts"] });
    expect(await examRepository.finish(db, USER_A, first.attempt.id, grade)).toBeNull();
    expect(await examRepository.open(db, USER_A)).toBeNull();
    expect((await examRepository.finished(db, USER_A, "P1")).map((row) => row.id)).toEqual([first.attempt.id]);
    expect(await examRepository.finished(db, USER_A, "P2")).toEqual([]);
    expect((await examRepository.lastFinished(db, USER_A))?.id).toBe(first.attempt.id);
    expect(await examRepository.lastFinished(db, USER_B)).toBeNull();
  });

  it("stores one answer per item, only into the owner's open attempt", async () => {
    const { db } = await testDatabase();
    const { attempt } = await examRepository.start(db, USER_A, P1);
    const answer = { attemptId: attempt.id, skill: "read_code" as const, choice: 1, correct: true };
    await examRepository.record(db, USER_A, { ...answer, itemId: "out-p1-211" });
    await examRepository.record(db, USER_A, { ...answer, skill: "write_code", itemId: "ex-p1-211", choice: null });
    expect((await examRepository.responses(db, USER_A, attempt.id)).map((row) => row.itemId)).toEqual([
      "out-p1-211",
      "ex-p1-211",
    ]);
    await expect(examRepository.record(db, USER_A, { ...answer, itemId: "out-p1-211" })).rejects.toBeInstanceOf(
      ExamConflictError,
    );
    await expect(examRepository.record(db, USER_A, { ...answer, itemId: "out-p1-212", choice: 4 })).rejects.toThrow();

    expect(await examRepository.responses(db, USER_B, attempt.id)).toEqual([]);
    expect(await examRepository.get(db, USER_B, attempt.id)).toBeNull();
    await expect(examRepository.record(db, USER_B, { ...answer, itemId: "out-p1-213" })).rejects.toThrow(
      "no open exam attempt",
    );
    await examRepository.finish(db, USER_A, attempt.id, { promoted: true, passedNow: [], verdict: {} });
    await expect(examRepository.record(db, USER_A, { ...answer, itemId: "out-p1-213" })).rejects.toThrow(
      "no open exam attempt",
    );
  });

  it("stores the rubric's runs append-only, once per run and try, into the owner's open attempt (#164)", async () => {
    const { db, pg } = await testDatabase();
    const { attempt } = await examRepository.start(db, USER_A, { ...P1, band: "P4", rulesVersion: "2026-12-15.1" });
    const entry = { criterion: "clear_names", met: true, line: 1, function: null, note: "Clear names." };
    const run = { attemptId: attempt.id, rulesVersion: "2026-12-15.1" };
    const refused = await examRepository.recordRubricRun(db, USER_A, {
      ...run,
      run: 1,
      try: 1,
      outcome: "invalid",
      criteria: null,
      problems: ["verdict_talk"],
    });
    expect(refused).toMatchObject({ run: 1, try: 1, outcome: "invalid", problems: ["verdict_talk"], criteria: null });
    const held = { ...run, run: 1, try: 2, outcome: "met" as const, criteria: [entry], problems: null };
    expect(await examRepository.recordRubricRun(db, USER_A, held)).toMatchObject({ outcome: "met", criteria: [entry] });
    // The same run and try again (two gradings at once): the first one stays.
    expect(await examRepository.recordRubricRun(db, USER_A, { ...held, outcome: "not_met" })).toBeNull();
    await examRepository.recordRubricRun(db, USER_A, { ...held, run: 2, try: 1, outcome: "not_met" });
    expect((await examRepository.rubricRuns(db, USER_A, attempt.id)).map((r) => [r.run, r.try, r.outcome])).toEqual([
      [1, 1, "invalid"],
      [1, 2, "met"],
      [2, 1, "not_met"],
    ]);

    // Out of range, or a shape that does not match the outcome, is refused by the table.
    for (const bad of [
      { ...held, run: 4, try: 1 },
      { ...held, run: 3, try: 3 },
      { ...held, run: 3, try: 1, criteria: null },
      { ...held, run: 3, try: 1, outcome: "invalid" as const },
    ]) {
      await expect(examRepository.recordRubricRun(db, USER_A, bad)).rejects.toThrow();
    }

    // Another learner neither reads nor writes them; nobody changes one once stored.
    expect(await examRepository.rubricRuns(db, USER_B, attempt.id)).toEqual([]);
    await expect(examRepository.recordRubricRun(db, USER_B, { ...held, run: 3 })).rejects.toThrow(
      "no open exam attempt",
    );
    await pg.exec("select set_config('app.user', 'user-a', false)");
    await expect(pg.exec(`update exam_rubric_runs set outcome = 'met'`)).rejects.toThrow();
    await pg.exec("select set_config('app.user', '', false)");

    // A finished attempt takes no more runs.
    await examRepository.finish(db, USER_A, attempt.id, { promoted: false, passedNow: [], verdict: {} });
    await expect(examRepository.recordRubricRun(db, USER_A, { ...held, run: 3 })).rejects.toThrow(
      "no open exam attempt",
    );
  });

  it("lets one grading at a time hold an open attempt's assessment, until its lease ends (#166)", async () => {
    const { db } = await testDatabase();
    const { attempt } = await examRepository.start(db, USER_A, { ...P1, band: "P4", rulesVersion: "2026-12-15.1" });
    const t0 = new Date("2026-12-15T10:00:00.000Z");
    const at = (seconds: number) => new Date(t0.getTime() + seconds * 1000);

    const lease = await examRepository.claimAssessment(db, USER_A, attempt.id, at(150), t0);
    expect(lease?.toISOString()).toBe(at(150).toISOString());
    // Held: nobody else takes it before it ends, another learner never.
    expect(await examRepository.claimAssessment(db, USER_A, attempt.id, at(160), at(10))).toBeNull();
    expect(await examRepository.claimAssessment(db, USER_B, attempt.id, at(160), at(200))).toBeNull();
    // The holder renews it with its token; a wrong token does nothing.
    expect(await examRepository.renewAssessment(db, USER_A, attempt.id, at(1), at(300))).toBeNull();
    const renewed = await examRepository.renewAssessment(db, USER_A, attempt.id, lease as Date, at(300));
    expect(renewed?.toISOString()).toBe(at(300).toISOString());
    expect(await examRepository.claimAssessment(db, USER_A, attempt.id, at(400), at(200))).toBeNull();
    // Past its end, another grading takes it; the old holder can no longer give it back.
    const taken = await examRepository.claimAssessment(db, USER_A, attempt.id, at(450), at(301));
    expect(taken?.toISOString()).toBe(at(450).toISOString());
    await examRepository.releaseAssessment(db, USER_A, attempt.id, renewed as Date);
    expect((await examRepository.get(db, USER_A, attempt.id))?.assessingUntil?.toISOString()).toBe(
      at(450).toISOString(),
    );
    await examRepository.releaseAssessment(db, USER_A, attempt.id, taken as Date);
    expect((await examRepository.get(db, USER_A, attempt.id))?.assessingUntil).toBeNull();
    expect(await examRepository.claimAssessment(db, USER_A, attempt.id, at(20), at(10))).not.toBeNull();

    // A finished attempt is never claimed, and its lease is cleared.
    const done = await examRepository.finish(db, USER_A, attempt.id, { promoted: false, passedNow: [], verdict: {} });
    expect(done?.assessingUntil).toBeNull();
    expect(await examRepository.claimAssessment(db, USER_A, attempt.id, at(900), at(800))).toBeNull();
  });

  it("removes only a run's refused tries of an open attempt when an admin resets it (#166)", async () => {
    const { db } = await testDatabase();
    const { attempt } = await examRepository.start(db, USER_A, { ...P1, band: "P4", rulesVersion: "2026-12-15.1" });
    const entry = { criterion: "clear_names", met: true, line: 1, function: null, note: "Clear names." };
    const base = { attemptId: attempt.id, rulesVersion: "2026-12-15.1" };
    const refused = { ...base, outcome: "invalid" as const, criteria: null, problems: ["schema"] };
    await examRepository.recordRubricRun(db, USER_A, {
      ...base,
      run: 1,
      try: 1,
      outcome: "met",
      criteria: [entry],
      problems: null,
    });
    await examRepository.recordRubricRun(db, USER_A, { ...refused, run: 2, try: 1 });
    await examRepository.recordRubricRun(db, USER_A, { ...refused, run: 2, try: 2 });

    expect(await examRepository.resetRubricRun(db, USER_B, attempt.id, 2)).toEqual([]);
    const removed = await examRepository.resetRubricRun(db, USER_A, attempt.id, 2);
    expect(removed.map((row) => [row.run, row.try])).toEqual([
      [2, 1],
      [2, 2],
    ]);
    expect(await examRepository.resetRubricRun(db, USER_A, attempt.id, 1)).toEqual([]);
    expect((await examRepository.rubricRuns(db, USER_A, attempt.id)).map((r) => [r.run, r.try])).toEqual([[1, 1]]);

    await examRepository.recordRubricRun(db, USER_A, { ...refused, run: 2, try: 1 });
    await examRepository.finish(db, USER_A, attempt.id, { promoted: false, passedNow: [], verdict: {} });
    expect(await examRepository.resetRubricRun(db, USER_A, attempt.id, 2)).toEqual([]);
  });

  it("keeps the band earned by exam on the profile", async () => {
    const { db } = await testDatabase();
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    const row = await profileRepository.upsert(db, USER_A, { earnedBand: "P2", overallBand: "P2" });
    expect(row).toMatchObject({ earnedBand: "P2", overallBand: "P2" });
  });
});
