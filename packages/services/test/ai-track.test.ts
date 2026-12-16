import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, lessonProgressRepository, profileRepository, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, describe, expect, it } from "vitest";
import {
  advanceLesson,
  answerClosedItem,
  checkPracticeCode,
  getAiTrack,
  getLessonDone,
  getLessonView,
  getReviewSession,
  getTodayOverview,
  giveHint,
  markAiIntroSeen,
  memoryAnalytics,
  openTrackLesson,
  PracticeError,
  revealSolution,
  setAnalyticsAdapter,
  trackProductEvent,
} from "../src/index.ts";
import { seedFakeContent } from "./support.ts";

// The "Python for AI" track for a learner (#13), on the fake curriculum: A1 has two lessons and a project, A2–A4 one
// lesson and a project each, A5 planned only. P3's single module is p3-m1; the P3 exam earns P4.

const anna = { userId: "user-a" };
const bruno = { userId: "user-b" };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values
    ('user-a', 'Anna', 'anna@a.test', true), ('user-b', 'Bruno', 'bruno@b.test', true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const day = (iso: string) => new Date(iso);

describe("the AI track's state (#13)", () => {
  it("is closed on P3, with what is missing: the P3 modules left and the P3 exam", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P3", currentPath: "P3_P4" });
    expect(await getAiTrack(anna, { db })).toEqual({
      state: { kind: "closed", missing: { modules: { done: 0, total: 1 }, exam: true } },
      introSeen: false,
      opened: false,
      lastActivityAt: null,
    });
  });

  it("stays closed for a band only estimated by the placement test", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { overallBand: "P5", currentPath: "P3_P4" });
    expect((await getAiTrack(anna, { db })).state.kind).toBe("closed");
    await expect(getLessonView(anna, "a1-l1", { db })).rejects.toMatchObject({ code: "not_reachable" });
    await expect(advanceLesson(anna, "a1-l1", 1, { db })).rejects.toBeInstanceOf(PracticeError);
  });

  it("refuses every way into an AI lesson while the track is closed: answers, checks, hints, the solution", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P3", currentPath: "P3_P4" });
    const closed = { code: "not_reachable" };
    await expect(
      answerClosedItem(anna, { lessonId: "a1-l1", itemId: "mc-a1-01", choice: 1 }, { db }),
    ).rejects.toMatchObject(closed);
    await expect(
      checkPracticeCode(anna, { lessonId: "a1-l1", itemId: "ex-a1-01", code: "print(1)", browser: null }, { db }),
    ).rejects.toMatchObject(closed);
    await expect(
      giveHint(anna, { lessonId: "a1-l1", itemId: "ex-a1-01", code: "", lang: "en" }, { db }),
    ).rejects.toMatchObject(closed);
    await expect(revealSolution(anna, { lessonId: "a1-l1", itemId: "ex-a1-01" }, { db })).rejects.toMatchObject(closed);
    expect(await lessonProgressRepository.list(db, anna.userId)).toEqual([]);
  });

  it("opens after the P3 exam with A1's first lesson next, and stores the moments once", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    const before = await getAiTrack(anna, { db });
    expect(before.state.kind).toBe("open");
    expect(before.state.kind === "open" && before.state.next.kind === "lesson" && before.state.next.place.step.id).toBe(
      "a1-l1",
    );
    expect(before).toMatchObject({ introSeen: false, opened: false });

    await markAiIntroSeen(anna, { db });
    const view = await getLessonView(anna, "a1-l1", { db, now: day("2027-03-10T09:00:00Z") });
    expect(view).toMatchObject({ track: "ai", path: null, module: { id: "a1", position: 1, of: 3 } });
    // Drawing the lesson (a prefetched link too) opens nothing: the lesson on screen does.
    expect(await getAiTrack(anna, { db })).toMatchObject({ introSeen: true, opened: false });
    expect(await openTrackLesson(anna, "a1-l1", { db, now: day("2027-03-10T09:00:00Z") })).toBe(true);
    const after = await getAiTrack(anna, { db });
    expect(after).toMatchObject({ introSeen: true, opened: true });
    // Bruno's track is his own.
    expect(await getAiTrack(bruno, { db })).toMatchObject({ introSeen: false, opened: false });
  });

  it("never touches the Python path in use", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    await lessonProgressRepository.advance(db, anna.userId, "a1-l1", 3, true);
    await getLessonView(anna, "a1-l2", { db });
    expect((await profileRepository.get(db, anna.userId))?.currentPath).toBe("P4_P5");
    const track = await getAiTrack(anna, { db });
    expect(track.state.kind === "open" && track.state.next.kind === "lesson" && track.state.next.place.step.id).toBe(
      "a1-l2",
    );
    expect(track.lastActivityAt).not.toBeNull();
  });

  it("ends an AI lesson with the track's own next step", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    await lessonProgressRepository.advance(db, anna.userId, "a1-l1", 3, true);
    const done = await getLessonDone(anna, "a1-l1", { db });
    expect(done).toMatchObject({ track: "ai", module: { id: "a1" }, moduleProgress: { done: 1, of: 3 } });
    expect(done?.next.kind === "lesson" && done.next.place.step.id).toBe("a1-l2");
  });
});

describe("an AI lesson counts like a Python one", () => {
  it("for the week goal and the weeks in a row", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    await lessonProgressRepository.advance(db, anna.userId, "a1-l1", 3, true, day("2027-03-10T09:00:00Z"));
    const today = await getTodayOverview(anna, { db, now: day("2027-03-10T18:00:00Z") });
    expect(today.week.days.find((entry) => entry.day === "2027-03-10")?.practised).toBe(true);
    expect(today.week.practisedDays).toBe(1);
    expect(today.completed).toContain("a1-l1");
  });

  it("for the review: its cards join the same FSRS queue", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    await lessonProgressRepository.advance(db, anna.userId, "p3-m1-l1", 4, true, day("2027-03-01T09:00:00Z"));
    await lessonProgressRepository.advance(db, anna.userId, "a1-l1", 3, true, day("2027-03-01T10:00:00Z"));
    const session = await getReviewSession(anna, { db, now: day("2027-03-20T09:00:00Z") });
    expect(session.totalCards).toBe(2);
    expect(session.cards.map((card) => card.lessonId).sort()).toEqual(["a1-l1", "p3-m1-l1"]);
  });
});

describe("the AI track's events (#21)", () => {
  afterEach(() => {
    setAnalyticsAdapter(undefined);
  });

  it("records track_opened once per learner, when a lesson of the track is first opened", async () => {
    const db = await database();
    const memory = memoryAnalytics();
    setAnalyticsAdapter(memory);
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    // Drawing the page alone (a link's prefetch) sends nothing.
    await getLessonView(anna, "a1-l1", { db });
    expect(memory.events.filter((event) => event.event === "track_opened")).toHaveLength(0);
    // A Python lesson opens no track.
    expect(await openTrackLesson(anna, "p1-m1-l1", { db })).toBe(false);
    expect(await openTrackLesson(anna, "a1-l1", { db })).toBe(true);
    expect(await openTrackLesson(anna, "a1-l1", { db })).toBe(false);
    expect(await openTrackLesson(anna, "a1-l2", { db })).toBe(false);
    const opened = memory.events.filter((event) => event.event === "track_opened");
    expect(opened.map((event) => [event.distinctId, event.properties])).toEqual([
      [anna.userId, { track: "ai", lessonId: "a1-l1" }],
    ]);
    // A closed track opens nothing.
    await profileRepository.upsert(db, bruno.userId, { earnedBand: "P3" });
    await expect(openTrackLesson(bruno, "a1-l1", { db })).rejects.toBeInstanceOf(PracticeError);
    expect(memory.events.filter((event) => event.event === "track_opened")).toHaveLength(1);
  });

  it("records ai_lesson_completed at the first completion of an AI lesson, with ids and counts only", async () => {
    const db = await database();
    const memory = memoryAnalytics();
    setAnalyticsAdapter(memory);
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", currentPath: "P4_P5" });
    const start = day("2027-03-10T09:00:00Z");
    await lessonProgressRepository.advance(db, anna.userId, "a1-l1", 3, false, start);
    await answerClosedItem(anna, { lessonId: "a1-l1", itemId: "mc-a1-01", choice: 1 }, { db });
    const end = day("2027-03-10T09:09:00Z");
    expect(await advanceLesson(anna, "a1-l1", 4, { db, now: end })).toMatchObject({ completed: true });
    await advanceLesson(anna, "a1-l1", 4, { db, now: day("2027-03-10T09:30:00Z") });
    const completed = memory.events.filter((event) => event.event === "ai_lesson_completed");
    expect(completed).toHaveLength(1);
    expect(completed[0]?.properties).toEqual({
      lessonId: "a1-l1",
      moduleId: "a1",
      position: 1,
      of: 3,
      project: false,
      seconds: expect.any(Number),
    });
    // It ends a session like any lesson: session_completed goes out too.
    expect(memory.events.filter((event) => event.event === "session_completed")).toHaveLength(1);
  });

  it("drops an AI event whose properties go beyond its contract", async () => {
    const memory = memoryAnalytics();
    setAnalyticsAdapter(memory);
    await trackProductEvent("track_opened", anna.userId, { track: "ai", lessonId: "a1-l1", code: "x" } as never);
    expect(memory.events).toEqual([]);
  });
});
