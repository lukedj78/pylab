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

  it("keeps the band earned by exam on the profile", async () => {
    const { db } = await testDatabase();
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    const row = await profileRepository.upsert(db, USER_A, { earnedBand: "P2", overallBand: "P2" });
    expect(row).toMatchObject({ earnedBand: "P2", overallBand: "P2" });
  });
});
