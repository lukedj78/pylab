import { describe, expect, it } from "vitest";
import { PlacementConflictError, placementRepository } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

describe("placement attempts", () => {
  it("keeps one open attempt per learner: starting again resumes it", async () => {
    const { db } = await testDatabase();
    const first = await placementRepository.start(db, USER_A, ["mc-p1-101"]);
    expect(first).toMatchObject({ userId: USER_A, suspended: ["mc-p1-101"], finishedAt: null });
    const again = await placementRepository.start(db, USER_A);
    expect(again.id).toBe(first.id);
    expect((await placementRepository.open(db, USER_A))?.id).toBe(first.id);
    expect(await placementRepository.open(db, USER_B)).toBeNull();

    await placementRepository.finish(db, USER_A, first.id, new Date("2026-12-14T10:00:00Z"));
    expect(await placementRepository.open(db, USER_A)).toBeNull();
    expect(await placementRepository.finish(db, USER_A, first.id)).toBeNull();
    const second = await placementRepository.start(db, USER_A);
    expect(second.id).not.toBe(first.id);
    expect((await placementRepository.latest(db, USER_A))?.id).toBe(second.id);
  });

  it("stores answers in order, once per position and per item, and only for their owner", async () => {
    const { db } = await testDatabase();
    const attempt = await placementRepository.start(db, USER_A);
    const answer = { attemptId: attempt.id, skill: "concepts" as const, choice: 1, correct: true };
    await placementRepository.record(db, USER_A, { ...answer, position: 1, itemId: "mc-p2-101" });
    await placementRepository.record(db, USER_A, { ...answer, position: 0, itemId: "mc-p1-101", choice: null });
    const rows = await placementRepository.responses(db, USER_A, attempt.id);
    expect(rows.map((row) => [row.position, row.itemId, row.choice])).toEqual([
      [0, "mc-p1-101", null],
      [1, "mc-p2-101", 1],
    ]);
    await expect(
      placementRepository.record(db, USER_A, { ...answer, position: 1, itemId: "mc-p3-101" }),
    ).rejects.toBeInstanceOf(PlacementConflictError);
    await expect(
      placementRepository.record(db, USER_A, { ...answer, position: 2, itemId: "mc-p1-101" }),
    ).rejects.toBeInstanceOf(PlacementConflictError);
    await expect(
      placementRepository.record(db, USER_A, { ...answer, position: 2, itemId: "mc-p4-101", choice: 7 }),
    ).rejects.toThrow();

    expect(await placementRepository.responses(db, USER_B, attempt.id)).toEqual([]);
    expect(await placementRepository.get(db, USER_B, attempt.id)).toBeNull();
    // Another learner cannot write into this attempt (RLS: the row would not be theirs).
    await expect(
      placementRepository.record(db, USER_B, { ...answer, position: 5, itemId: "mc-p5-101" }),
    ).rejects.toThrow("no open placement attempt");
    await placementRepository.finish(db, USER_A, attempt.id);
    await expect(
      placementRepository.record(db, USER_A, { ...answer, position: 2, itemId: "mc-p5-101" }),
    ).rejects.toThrow("no open placement attempt");
  });
});
