import { describe, expect, it } from "vitest";
import { trackProgressRepository, withUser } from "../src/index.ts";
import { trackProgress } from "../src/schema/tracks.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const at = (iso: string) => new Date(iso);

describe("track progress (the AI track's moments, #13)", () => {
  it("has no row until a moment happens", async () => {
    const { db } = await testDatabase();
    expect(await trackProgressRepository.get(db, USER_A, "ai")).toBeNull();
  });

  it("stores the opening screen seen and the track opened once: the first time stays", async () => {
    const { db } = await testDatabase();
    expect(await trackProgressRepository.markIntroSeen(db, USER_A, "ai", at("2027-03-10T09:00:00Z"))).toBe(true);
    expect(await trackProgressRepository.markIntroSeen(db, USER_A, "ai", at("2027-03-11T09:00:00Z"))).toBe(false);
    expect(await trackProgressRepository.markOpened(db, USER_A, "ai", at("2027-03-10T09:05:00Z"))).toBe(true);
    expect(await trackProgressRepository.markOpened(db, USER_A, "ai", at("2027-03-12T09:00:00Z"))).toBe(false);
    expect(await trackProgressRepository.get(db, USER_A, "ai")).toMatchObject({
      introSeenAt: at("2027-03-10T09:00:00Z"),
      openedAt: at("2027-03-10T09:05:00Z"),
    });
  });

  it("is isolated by row-level security: a learner reads and writes only their own", async () => {
    const { db } = await testDatabase();
    await trackProgressRepository.markOpened(db, USER_A, "ai");
    expect(await trackProgressRepository.get(db, USER_B, "ai")).toBeNull();
    // The policy itself, with no where clause: Bruno's context sees none of Anna's rows.
    expect(await withUser(db, USER_B, (tx) => tx.select().from(trackProgress))).toEqual([]);
    await expect(
      withUser(db, USER_B, (tx) => tx.insert(trackProgress).values({ userId: USER_A, track: "ai" })),
    ).rejects.toThrow();
    // Bruno opening the track is his own row.
    expect(await trackProgressRepository.markOpened(db, USER_B, "ai")).toBe(true);
  });

  it("refuses an unknown track, and the app can neither delete a row nor rewrite when it was created", async () => {
    const { db } = await testDatabase();
    await trackProgressRepository.markOpened(db, USER_A, "ai");
    await expect(trackProgressRepository.markOpened(db, USER_A, "python" as never)).rejects.toThrow();
    await expect(db.execute("delete from track_progress" as never)).rejects.toThrow();
    await expect(
      withUser(db, USER_A, (tx) => tx.update(trackProgress).set({ createdAt: at("2020-01-01T00:00:00Z") })),
    ).rejects.toThrow();
  });
});
