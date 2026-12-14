import { describe, expect, it } from "vitest";
import { milestoneRepository, withUser } from "../src/index.ts";
import { learnerMilestones } from "../src/schema/milestones.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const at = (iso: string) => new Date(iso);

describe("learner milestones", () => {
  it("stores a milestone once: the first date stays and a second call returns nothing new", async () => {
    const { db } = await testDatabase();
    const first = await milestoneRepository.record(
      db,
      USER_A,
      ["first-run", "first-lesson"],
      at("2026-12-14T09:00:00Z"),
    );
    expect([...first].sort()).toEqual(["first-lesson", "first-run"]);
    expect(
      await milestoneRepository.record(db, USER_A, ["first-run", "error-fixed"], at("2026-12-15T09:00:00Z")),
    ).toEqual(["error-fixed"]);
    const rows = await milestoneRepository.list(db, USER_A);
    expect(rows.map((r) => r.key).sort()).toEqual(["error-fixed", "first-lesson", "first-run"]);
    expect(rows.find((r) => r.key === "first-run")?.earnedAt).toEqual(at("2026-12-14T09:00:00Z"));
    expect(await milestoneRepository.record(db, USER_A, [])).toEqual([]);
  });

  it("marks milestones as seen, once", async () => {
    const { db } = await testDatabase();
    await milestoneRepository.record(db, USER_A, ["first-run"]);
    await milestoneRepository.markSeen(db, USER_A, ["first-run"], at("2026-12-14T10:00:00Z"));
    await milestoneRepository.markSeen(db, USER_A, ["first-run"], at("2026-12-20T10:00:00Z"));
    const [row] = await milestoneRepository.list(db, USER_A);
    expect(row?.seenAt).toEqual(at("2026-12-14T10:00:00Z"));
  });

  it("is isolated by row-level security: a learner reads and writes only their own", async () => {
    const { db } = await testDatabase();
    await milestoneRepository.record(db, USER_A, ["first-run"]);
    expect(await milestoneRepository.list(db, USER_B)).toEqual([]);
    // Bruno earning the same key is his own row, not a conflict with Anna's.
    expect(await milestoneRepository.record(db, USER_B, ["first-run"])).toEqual(["first-run"]);
    expect(await milestoneRepository.list(db, USER_A)).toHaveLength(1);
    // The policy itself, with no where clause: Bruno's context sees only Bruno's row.
    const seen = await withUser(db, USER_B, (tx) => tx.select().from(learnerMilestones));
    expect(seen.map((row) => row.userId)).toEqual([USER_B]);
    // And cannot write a row for somebody else.
    await expect(
      withUser(db, USER_B, (tx) => tx.insert(learnerMilestones).values({ userId: USER_A, key: "sneaky" })),
    ).rejects.toThrow();
  });

  it("cannot be deleted by the application role", async () => {
    const { db } = await testDatabase();
    await milestoneRepository.record(db, USER_A, ["first-run"]);
    await expect(db.execute("delete from learner_milestones" as never)).rejects.toThrow();
  });

  it("lets the application role stamp seen_at and nothing else", async () => {
    const { db } = await testDatabase();
    await milestoneRepository.record(db, USER_A, ["first-run"]);
    await expect(
      withUser(db, USER_A, (tx) => tx.update(learnerMilestones).set({ earnedAt: at("2020-01-01T00:00:00Z") })),
    ).rejects.toThrow();
    await expect(
      withUser(db, USER_A, (tx) => tx.update(learnerMilestones).set({ seenAt: at("2026-12-14T10:00:00Z") })),
    ).resolves.toBeDefined();
  });
});
