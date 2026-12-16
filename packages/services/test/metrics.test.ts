import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, schema, withUser } from "@pylab/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { keepOutcome } from "../src/content-outcome.ts";
import {
  adminMetrics,
  adminOverview,
  learnerOutcome,
  listItemBank,
  METRIC_TARGETS,
  median,
  metricsMonths,
  NotAdminError,
  summarizeMetrics,
} from "../src/index.ts";
import { fake } from "./support.ts";

const ROME = "Europe/Rome";
const ADMIN = { role: "admin" };
const at = (iso: string) => new Date(iso);
const registered = { createdAt: at("2026-12-01T09:00:00Z") };

describe("a learner's outcome", () => {
  const outcome = (placement: string | null, practice: string[], now: string) =>
    learnerOutcome(
      registered,
      { placementFinishedAt: placement ? at(placement) : null, practiceAt: practice.map(at) },
      at(now),
      ROME,
    );

  it("is not activated without a finished placement test, whatever else they did", () => {
    expect(outcome(null, ["2026-12-02T10:00:00Z"], "2026-12-20T10:00:00Z")).toMatchObject({
      placementDone: false,
      activated: false,
      d7: null,
    });
  });

  it("is placed but not activated until a session follows the placement test", () => {
    expect(outcome("2026-12-01T09:20:00Z", [], "2026-12-20T10:00:00Z")).toMatchObject({
      placementDone: true,
      activated: false,
      minutesToFirstSession: null,
    });
  });

  it("counts the first session after the placement test, in minutes from registering", () => {
    const result = outcome(
      "2026-12-01T09:20:00Z",
      ["2026-12-01T09:10:00Z", "2026-12-01T09:30:00Z", "2026-12-01T09:40:00Z"],
      "2026-12-01T10:00:00Z",
    );
    // The practice at 09:10 came before the test ended: the first session is the one at 09:30.
    expect(result.minutesToFirstSession).toBe(30);
    expect(result.activated).toBe(true);
  });

  it("leaves D7 and D30 open until the window has closed, then counts 3 and 10 sessions", () => {
    const days = (n: number[]) => n.map((d) => `2026-12-${String(2 + d).padStart(2, "0")}T10:00:00Z`);
    // First session on 2 December (day 0); the window closes on 9 December.
    expect(outcome("2026-12-02T08:00:00Z", days([0, 1, 2]), "2026-12-08T10:00:00Z").d7).toBeNull();
    expect(outcome("2026-12-02T08:00:00Z", days([0, 1, 2]), "2026-12-09T10:00:00Z").d7).toBe(true);
    expect(outcome("2026-12-02T08:00:00Z", days([0, 1]), "2026-12-09T10:00:00Z").d7).toBe(false);
    const ten = days([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(outcome("2026-12-02T08:00:00Z", ten, "2026-12-31T10:00:00Z").d30).toBeNull();
    expect(outcome("2026-12-02T08:00:00Z", ten, "2027-01-01T10:00:00Z").d30).toBe(true);
    expect(outcome("2026-12-02T08:00:00Z", ten.slice(0, 9), "2027-01-01T10:00:00Z").d30).toBe(false);
  });

  it("counts a session on the seventh day and not on the eighth", () => {
    const now = "2026-12-12T10:00:00Z";
    // Day 0 is 2 December, the 7th day is 8 December, the 8th is 9 December.
    expect(
      outcome("2026-12-02T08:00:00Z", ["2026-12-02T10:00:00Z", "2026-12-03T10:00:00Z", "2026-12-08T10:00:00Z"], now).d7,
    ).toBe(true);
    expect(
      outcome("2026-12-02T08:00:00Z", ["2026-12-02T10:00:00Z", "2026-12-03T10:00:00Z", "2026-12-09T10:00:00Z"], now).d7,
    ).toBe(false);
  });

  it("counts a day once however many attempts it holds, and days in the learner's time zone", () => {
    // 23:30 UTC on 2 December is already 3 December in Rome: the same day as the next morning's attempts.
    const result = outcome(
      "2026-12-02T08:00:00Z",
      ["2026-12-02T10:00:00Z", "2026-12-02T23:30:00Z", "2026-12-03T08:00:00Z", "2026-12-03T09:00:00Z"],
      "2026-12-12T10:00:00Z",
    );
    expect(result.d7).toBe(false); // two days of practice, not three
    expect(
      outcome(
        "2026-12-02T08:00:00Z",
        ["2026-12-02T10:00:00Z", "2026-12-02T23:30:00Z", "2026-12-04T08:00:00Z"],
        "2026-12-12T10:00:00Z",
      ).d7,
    ).toBe(true); // 2, 3 and 4 December in Rome
  });

  it("ignores what has not happened yet", () => {
    expect(outcome("2026-12-01T09:20:00Z", ["2026-12-20T10:00:00Z"], "2026-12-10T10:00:00Z").activated).toBe(false);
  });
});

describe("the median", () => {
  it("is the middle value, the mean of the two middle ones, and null for nothing", () => {
    expect(median([])).toBeNull();
    expect(median([9, 1, 5])).toBe(5);
    expect(median([10, 40, 20, 30])).toBe(25);
  });
});

describe("the months shown", () => {
  it("are six, oldest first, the current one last", () => {
    expect(metricsMonths(at("2026-12-14T12:00:00Z"))).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(metricsMonths(at("2027-02-01T00:00:00Z")).slice(0, 2)).toEqual(["2026-09", "2026-10"]);
  });
});

describe("the targets of the PRD", () => {
  it("are 30 minutes, 40% with 3 sessions in a week and 20% with 10 in a month", () => {
    expect(METRIC_TARGETS).toEqual({
      firstSessionMinutes: 30,
      d7: { days: 7, sessions: 3, share: 0.4 },
      d30: { days: 30, sessions: 10, share: 0.2 },
    });
  });
});

describe("summing the facts", () => {
  const account = (id: string, email: string, createdAt: string, role: string | null = null) => ({
    id,
    email,
    role,
    createdAt: at(createdAt),
  });

  it("counts a month's funnel and leaves the admins out, by role and by ADMIN_EMAILS", () => {
    const now = at("2026-12-14T12:00:00Z");
    const accounts = [
      account("a", "anna@a.test", "2026-11-03T09:00:00Z"),
      account("b", "bruno@b.test", "2026-11-04T09:00:00Z"),
      account("root", "luca@a.test", "2026-11-01T09:00:00Z"),
      account("adm", "other-admin@a.test", "2026-11-01T09:00:00Z", "admin"),
    ];
    const done = {
      placementFinishedAt: at("2026-11-03T09:10:00Z"),
      practiceAt: [at("2026-11-03T09:20:00Z"), at("2026-11-04T10:00:00Z"), at("2026-11-05T10:00:00Z")],
      exams: [],
    };
    const result = summarizeMetrics({
      accounts,
      invites: [
        { createdAt: at("2026-11-02T10:00:00Z"), usedByEmail: "anna@a.test" },
        { createdAt: at("2026-11-02T10:00:00Z"), usedByEmail: null },
        { createdAt: at("2026-11-02T10:00:00Z"), usedByEmail: "LUCA@a.test" },
        { createdAt: at("2026-11-02T10:00:00Z"), usedByEmail: "other-admin@a.test" },
      ],
      facts: new Map([
        ["a", done],
        ["b", { placementFinishedAt: at("2026-11-04T09:30:00Z"), practiceAt: [], exams: [] }],
        ["root", done],
        ["adm", done],
      ]),
      adminEmails: ["luca@a.test"],
      now,
      timeZone: ROME,
    });
    expect(result.cohorts.map((c) => c.month)).toEqual(["2026-12", "2026-11"]);
    expect(result.cohorts[1]).toEqual({
      month: "2026-11",
      invited: 2,
      registered: 2,
      placementDone: 2,
      activated: 1,
      d7: { eligible: 1, met: 1 },
      // 41 days on, her 30 days are over with only 3 days of practice.
      d30: { eligible: 1, met: 0 },
    });
    expect(result.cohorts[0]).toMatchObject({ month: "2026-12", invited: 0, registered: 0 });
    expect(result.d7).toEqual({ eligible: 1, met: 1 });
    expect(result.firstSession).toEqual({ activated: 1, medianMinutes: 20, withinTarget: 1 });
    expect(result.empty).toBe(false);
  });

  it("is empty while no one but the admins has signed up or been invited", () => {
    const result = summarizeMetrics({
      accounts: [account("adm", "luca@a.test", "2026-11-01T09:00:00Z", "admin")],
      invites: [{ createdAt: at("2026-11-02T10:00:00Z"), usedByEmail: "luca@a.test" }],
      facts: new Map(),
      adminEmails: [],
      now: at("2026-12-14T12:00:00Z"),
      timeZone: ROME,
    });
    expect(result.empty).toBe(true);
    expect(result.cohorts.map((c) => c.month)).toEqual(["2026-12"]);
    expect(result.firstSession).toEqual({ activated: 0, medianMinutes: null, withinTarget: 0 });
    expect(result.exams).toEqual([]);
  });

  it("leaves out accounts and invites older than the months shown", () => {
    const result = summarizeMetrics({
      accounts: [account("old", "old@a.test", "2026-01-05T09:00:00Z")],
      invites: [{ createdAt: at("2026-01-02T10:00:00Z"), usedByEmail: "old@a.test" }],
      facts: new Map(),
      adminEmails: [],
      now: at("2026-12-14T12:00:00Z"),
      timeZone: ROME,
    });
    expect(result.empty).toBe(true);
  });
});

describe("the Measures page on the database", () => {
  const NOW = at("2026-12-14T12:00:00Z");

  async function database() {
    const pg = new PGlite();
    const owner = drizzle({ client: pg, schema });
    await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await pg.exec("set role app_rls");
    return owner as unknown as Db;
  }

  const person = (db: Db, id: string, email: string, createdAt: string, role: string | null = null) =>
    db
      .insert(schema.user)
      .values({ id, name: `Name of ${id}`, email, emailVerified: true, role, createdAt: at(createdAt) });
  const placement = (db: Db, userId: string, startedAt: string, finishedAt: string | null) =>
    withUser(db, userId, (tx) =>
      tx.insert(schema.placementAttempts).values({
        userId,
        startedAt: at(startedAt),
        finishedAt: finishedAt ? at(finishedAt) : null,
      }),
    );
  const closed = (db: Db, userId: string, createdAt: string, context: "practice" | "placement" | "exam" = "practice") =>
    withUser(db, userId, (tx) =>
      tx
        .insert(schema.itemAnswers)
        .values({ userId, itemId: "item-1", context, choice: 0, correct: true, createdAt: at(createdAt) }),
    );
  const code = (db: Db, userId: string, createdAt: string, context: "practice" | "placement" | "exam" = "practice") =>
    withUser(db, userId, (tx) =>
      tx.insert(schema.codeSubmissions).values({
        userId,
        itemId: "item-2",
        context,
        runner: "browser",
        passed: true,
        testsPassed: 2,
        testsTotal: 2,
        createdAt: at(createdAt),
      }),
    );
  const lesson = (db: Db, userId: string, completedAt: string) =>
    withUser(db, userId, (tx) =>
      tx.insert(schema.lessonProgress).values({
        userId,
        lessonId: "p1-m1-l1",
        startedAt: at(completedAt),
        completedAt: at(completedAt),
      }),
    );
  const exam = (db: Db, userId: string, band: "P1" | "P2", finishedAt: string, promoted: boolean) =>
    withUser(db, userId, (tx) =>
      tx.insert(schema.examAttempts).values({
        userId,
        band,
        version: 1,
        rulesVersion: "v1",
        startedAt: at(finishedAt),
        finishedAt: at(finishedAt),
        promoted,
        passedNow: promoted ? ["read_code"] : [],
      }),
    );

  const deps = (db: Db) => ({
    db,
    budget: { anthropicMonthlyUsd: 20, warnAt: 0.8 },
    adminEmails: ["luca@a.test"],
    now: NOW,
    timeZone: ROME,
  });

  async function seed() {
    const db = await database();
    // November: Anna is activated with three sessions in her first week; Bruno finished the test and stopped.
    await person(db, "anna", "anna@a.test", "2026-11-03T09:00:00Z");
    await person(db, "bruno", "bruno@a.test", "2026-11-04T09:00:00Z");
    // December: Carla retook the placement test; her first finished one starts the count. Dino never finished it.
    await person(db, "carla", "carla@a.test", "2026-12-02T08:00:00Z");
    await person(db, "dino", "dino@a.test", "2026-12-05T08:00:00Z");
    // The admins: by role, and by ADMIN_EMAILS with no role yet.
    await person(db, "adm", "boss@a.test", "2026-11-01T08:00:00Z", "admin");
    await person(db, "luca", "luca@a.test", "2026-11-01T08:00:00Z");
    // Olga registered long before the months shown: she adds only this month's exam.
    await person(db, "olga", "olga@a.test", "2026-01-10T08:00:00Z");
    await exam(db, "olga", "P2", "2026-12-12T10:00:00Z", true);
    await exam(db, "olga", "P2", "2026-11-12T10:00:00Z", true);

    await placement(db, "anna", "2026-11-03T09:01:00Z", "2026-11-03T09:11:00Z");
    await code(db, "anna", "2026-11-03T09:20:00Z");
    await closed(db, "anna", "2026-11-03T09:25:00Z");
    await closed(db, "anna", "2026-11-04T10:00:00Z");
    await lesson(db, "anna", "2026-11-06T10:00:00Z");
    // Answers given in the placement test and in the exam are not practice.
    await closed(db, "bruno", "2026-11-04T09:20:00Z", "placement");
    await code(db, "bruno", "2026-11-12T09:20:00Z", "exam");
    await placement(db, "bruno", "2026-11-04T09:10:00Z", "2026-11-04T09:25:00Z");

    // An attempt left open does not count as finishing the test, and the retakes after it do not move the first one.
    await placement(db, "carla", "2026-12-01T20:00:00Z", null);
    await placement(db, "carla", "2026-12-02T08:01:00Z", "2026-12-02T08:12:00Z");
    await placement(db, "carla", "2026-12-09T08:01:00Z", "2026-12-09T08:12:00Z");
    await code(db, "carla", "2026-12-02T08:40:00Z");
    await placement(db, "dino", "2026-12-05T08:01:00Z", null);

    for (const id of ["adm", "luca"]) {
      await placement(db, id, "2026-11-01T08:01:00Z", "2026-11-01T08:11:00Z");
      await closed(db, id, "2026-11-01T08:20:00Z");
      await exam(db, id, "P1", "2026-12-03T10:00:00Z", true);
    }

    await exam(db, "anna", "P1", "2026-12-04T10:00:00Z", true);
    await exam(db, "anna", "P2", "2026-12-10T10:00:00Z", false);
    await exam(db, "bruno", "P1", "2026-12-11T10:00:00Z", false);
    await exam(db, "bruno", "P1", "2026-11-20T10:00:00Z", true); // last month: not in the exams of December

    await db.insert(schema.signupInvite).values([
      {
        code: "AAAAAAAAAA",
        createdAt: at("2026-11-02T10:00:00Z"),
        expiresAt: at("2027-01-01T00:00:00Z"),
        usedAt: at("2026-11-03T08:55:00Z"),
        usedByEmail: "anna@a.test",
      },
      {
        code: "BBBBBBBBBB",
        createdAt: at("2026-11-02T10:00:00Z"),
        expiresAt: at("2027-01-01T00:00:00Z"),
        usedAt: at("2026-11-04T08:55:00Z"),
        usedByEmail: "bruno@a.test",
      },
      // Used by someone whose account was deleted since: still invited, no longer registered.
      {
        code: "CCCCCCCCCC",
        createdAt: at("2026-11-02T10:00:00Z"),
        expiresAt: at("2027-01-01T00:00:00Z"),
        usedAt: at("2026-11-08T08:55:00Z"),
        usedByEmail: "gone@a.test",
      },
      {
        code: "DDDDDDDDDD",
        createdAt: at("2026-12-01T10:00:00Z"),
        expiresAt: at("2027-01-01T00:00:00Z"),
        usedAt: at("2026-12-02T07:55:00Z"),
        usedByEmail: "carla@a.test",
      },
      {
        code: "EEEEEEEEEE",
        createdAt: at("2026-12-01T10:00:00Z"),
        expiresAt: at("2027-01-01T00:00:00Z"),
        usedAt: at("2026-12-05T07:55:00Z"),
        usedByEmail: "dino@a.test",
      },
      { code: "FFFFFFFFFF", createdAt: at("2026-12-01T10:00:00Z"), expiresAt: at("2027-01-01T00:00:00Z") },
      {
        code: "GGGGGGGGGG",
        createdAt: at("2026-11-01T10:00:00Z"),
        expiresAt: at("2027-01-01T00:00:00Z"),
        usedAt: at("2026-11-01T10:30:00Z"),
        usedByEmail: "luca@a.test",
      },
    ]);
    return db;
  }

  it("builds the funnel, D7, the first session, the exams and the cost from the tables", async () => {
    const db = await seed();
    const metrics = await adminMetrics(ADMIN, deps(db));
    expect(metrics.month).toBe("2026-12");
    expect(metrics.cohorts).toEqual([
      {
        month: "2026-12",
        invited: 3,
        registered: 2,
        placementDone: 1,
        activated: 1,
        // Carla's first session was on 2 December, so her week closes on 9 December: she had one day of practice.
        d7: { eligible: 1, met: 0 },
        d30: { eligible: 0, met: 0 },
      },
      {
        month: "2026-11",
        invited: 3,
        registered: 2,
        placementDone: 2,
        activated: 1,
        // Anna: 3, 4 and 6 November are three days within her first week (3 to 9 November).
        d7: { eligible: 1, met: 1 },
        d30: { eligible: 1, met: 0 },
      },
    ]);
    expect(metrics.d7).toEqual({ eligible: 2, met: 1 });
    expect(metrics.d30).toEqual({ eligible: 1, met: 0 });
    // Anna: registered at 09:00, first practice at 09:20; Carla: 08:00 and 08:40.
    expect(metrics.firstSession).toEqual({ activated: 2, medianMinutes: 30, withinTarget: 1 });
    expect(metrics.exams).toEqual([
      { band: "P1", attempts: 2, passed: 1 },
      { band: "P2", attempts: 2, passed: 1 },
    ]);
    expect(metrics.cost).toEqual({
      perActiveUserUsd: null,
      activeUsers: 0,
      thresholdUsd: 1,
      overThreshold: false,
    });
    expect(metrics.empty).toBe(false);
  });

  it("drops an account that was deleted, with all it did", async () => {
    const db = await seed();
    await person(db, "eve", "eve@a.test", "2026-12-03T08:00:00Z");
    await placement(db, "eve", "2026-12-03T08:01:00Z", "2026-12-03T08:10:00Z");
    await code(db, "eve", "2026-12-03T08:20:00Z");
    await exam(db, "eve", "P1", "2026-12-06T10:00:00Z", true);
    const before = await adminMetrics(ADMIN, deps(db));
    expect(before.cohorts[0]).toMatchObject({ registered: 3, placementDone: 2, activated: 2 });
    expect(before.exams[0]).toEqual({ band: "P1", attempts: 3, passed: 2 });
    await db.delete(schema.user).where(eq(schema.user.id, "eve"));
    const after = await adminMetrics(ADMIN, deps(db));
    expect(after.cohorts[0]).toMatchObject({ registered: 2, placementDone: 1, activated: 1, invited: 3 });
    expect(after.exams[0]).toEqual({ band: "P1", attempts: 2, passed: 1 });
  });

  it("holds no name, email or id of anyone", async () => {
    const db = await seed();
    const text = JSON.stringify(await adminMetrics(ADMIN, deps(db)));
    for (const secret of ["anna", "bruno", "carla", "dino", "luca", "boss", "a.test", "Name of", "AAAAAAAAAA"]) {
      expect(text.toLowerCase()).not.toContain(secret.toLowerCase());
    }
  });

  it("is empty on a database with no one but the admins", async () => {
    const db = await database();
    await person(db, "adm", "boss@a.test", "2026-11-01T08:00:00Z", "admin");
    const metrics = await adminMetrics(ADMIN, deps(db));
    expect(metrics.empty).toBe(true);
    expect(metrics.cohorts).toHaveLength(1);
  });

  it("is for admins only", async () => {
    const db = await database();
    for (const role of ["editor", "author", "user", null]) {
      await expect(adminMetrics({ role }, deps(db))).rejects.toBeInstanceOf(NotAdminError);
    }
  });

  describe("the overview", () => {
    const actor = { role: "admin", userId: "adm" };
    const overviewDeps = (db: Db, range?: "7d" | "30d" | "all") => ({ ...deps(db), range, curriculum: fake });

    it("shows the numbers of the Measures page, not its own", async () => {
      const db = await seed();
      const metrics = await adminMetrics(ADMIN, deps(db));
      const overview = await adminOverview(actor, overviewDeps(db, "all"));
      expect(overview.metrics).toEqual(metrics);
    });

    it("lists what needs attention: invites running out in 3 days, people suspended for over 2 weeks", async () => {
      const db = await seed();
      await db.insert(schema.signupInvite).values([
        { code: "HHHHHHHHHH", createdAt: at("2026-12-01T10:00:00Z"), expiresAt: at("2026-12-16T11:00:00Z") },
        { code: "IIIIIIIIII", createdAt: at("2026-12-01T10:00:00Z"), expiresAt: at("2026-12-20T11:00:00Z") },
      ]);
      await db.update(schema.user).set({ banned: true }).where(eq(schema.user.id, "dino"));
      await db.update(schema.user).set({ banned: true }).where(eq(schema.user.id, "bruno"));
      await db.insert(schema.adminAudit).values([
        { action: "ban", actorUserId: "adm", targetUserId: "dino", at: at("2026-11-20T10:00:00Z") },
        { action: "ban", actorUserId: "adm", targetUserId: "bruno", at: at("2026-12-10T10:00:00Z") },
      ]);
      const { todo } = await adminOverview(actor, overviewDeps(db));
      expect(todo).toEqual({ expiringInvites: 1, longSuspended: 1, failingItems: null });
    });

    it("gives the AI cost per active user by week", async () => {
      const db = await seed();
      await db.insert(schema.aiUsage).values([
        { at: at("2026-12-09T10:00:00Z"), task: "chat", provider: "anthropic", model: "m", userRef: "a", costUsd: 0.2 },
        { at: at("2026-12-10T10:00:00Z"), task: "chat", provider: "anthropic", model: "m", userRef: "b", costUsd: 0.4 },
        { at: at("2026-12-14T10:00:00Z"), task: "chat", provider: "anthropic", model: "m", userRef: "a", costUsd: 0.1 },
      ]);
      const { costWeeks, weeklyTargetUsd } = await adminOverview(actor, overviewDeps(db, "7d"));
      expect(costWeeks.map((w) => w.week)).toEqual(["2026-12-07", "2026-12-14"]);
      expect(costWeeks[0]).toMatchObject({ activeUsers: 2 });
      expect(costWeeks[0]?.perActiveUserUsd).toBeCloseTo(0.3);
      expect(costWeeks[1]?.perActiveUserUsd).toBeCloseTo(0.1);
      expect(weeklyTargetUsd).toBeGreaterThan(0);
    });

    it("leaves suspended admins out of the long suspensions", async () => {
      const db = await seed();
      await db.update(schema.user).set({ banned: true }).where(eq(schema.user.id, "adm"));
      await db
        .insert(schema.adminAudit)
        .values({ action: "ban", actorUserId: "adm", targetUserId: "adm", at: at("2026-11-01T10:00:00Z") });
      expect((await adminOverview(actor, overviewDeps(db))).todo.longSuspended).toBe(0);
    });

    it("cuts the weeks at Monday 00:00 UTC", async () => {
      const db = await seed();
      await db.insert(schema.aiUsage).values([
        { at: at("2026-12-13T23:59:00Z"), task: "chat", provider: "anthropic", model: "m", userRef: "a", costUsd: 1 },
        { at: at("2026-12-14T00:00:00Z"), task: "chat", provider: "anthropic", model: "m", userRef: "b", costUsd: 2 },
      ]);
      const { costWeeks } = await adminOverview(actor, overviewDeps(db, "7d"));
      expect(costWeeks.map((w) => [w.week, w.usd, w.activeUsers])).toEqual([
        ["2026-12-07", 1, 1],
        ["2026-12-14", 2, 1],
      ]);
    });

    it("sums D7 and D30 over the months shown, like its bars", async () => {
      const db = await seed();
      const week = await adminOverview(actor, overviewDeps(db, "7d"));
      expect(week.metrics.cohorts.map((c) => c.month)).toEqual(["2026-12"]);
      expect(week.metrics.d7).toEqual(week.metrics.cohorts[0]?.d7);
      expect((await adminOverview(actor, overviewDeps(db, "all"))).metrics.d7).toEqual({ eligible: 2, met: 1 });
    });

    it("keeps the outcome of a check and shows the failing exercises from the latest full run", async () => {
      const db = await seed();
      const none = await adminOverview(actor, overviewDeps(db));
      expect(none.todo.failingItems).toBeNull();
      expect(none.checks).toBeNull();
      expect(none.itemsByBand.every((b) => b.failing === null)).toBe(true);

      const broken = fake.items[0] as (typeof fake.items)[number];
      await keepOutcome(
        db,
        fake.release,
        "full",
        {
          ok: false,
          runs: 10,
          scanned: 3,
          ms: 5,
          problems: [
            { id: broken.id, check: "reference_passes", detail: "2 of 3 passed" },
            { id: `${broken.id} starter`, check: "start_fails", detail: "all pass" },
          ],
        },
        { userId: "adm" },
      );
      const after = await adminOverview(actor, overviewDeps(db));
      // One exercise, however many checks it fails; lessons and exams do not count.
      expect(after.todo.failingItems).toBe(1);
      expect(after.itemsByBand.find((b) => b.band === broken.band)?.failing).toBe(1);
      expect(after.checks?.stale).toBe(false);
      // A later partial publish makes the full run stale, and never clears it.
      await keepOutcome(db, fake.release + 1, "partial", { ok: true, problems: [], runs: 1, scanned: 0, ms: 1 });
      const stale = await adminOverview(actor, overviewDeps(db));
      expect(stale.checks?.stale).toBe(true);
      expect(stale.todo.failingItems).toBe(1);
      // Only ids, checks and details are kept: no code, no tests.
      expect(JSON.stringify(await db.select().from(schema.contentCheckRuns))).not.toContain("solution");
    });

    it("marks and filters the exercises the last full check named, for the list", async () => {
      const db = await seed();
      const broken = fake.items[0] as (typeof fake.items)[number];
      const none = await listItemBank(ADMIN, { db, curriculum: fake });
      expect(none.rows.every((r) => r.failing === null)).toBe(true);
      await keepOutcome(
        db,
        fake.release,
        "full",
        {
          ok: false,
          runs: 1,
          scanned: 0,
          ms: 1,
          problems: [{ id: `${broken.id} starter`, check: "start_fails", detail: "x" }],
        },
        { userId: "adm" },
      );
      const only = await listItemBank(ADMIN, { db, failingOnly: true, curriculum: fake });
      expect(only.rows.map((r) => r.id)).toEqual([broken.id]);
      const other = fake.items.find((i) => i.band !== broken.band);
      if (other) {
        const byBand = await listItemBank(ADMIN, { db, band: other.band, curriculum: fake });
        expect(byBand.rows.every((r) => r.band === other.band && r.failing === false)).toBe(true);
        expect((await listItemBank(ADMIN, { db, band: other.band, failingOnly: true, curriculum: fake })).rows).toEqual(
          [],
        );
      }
    });

    it("counts the published exercises by band", async () => {
      const db = await seed();
      const { itemsByBand } = await adminOverview(actor, overviewDeps(db));
      expect(itemsByBand.length).toBeGreaterThan(0);
      expect(itemsByBand.reduce((t, b) => t + b.published, 0)).toBe(fake.items.length);
      expect(itemsByBand.every((b) => b.failing === null)).toBe(true);
    });

    it("holds no name, email or id of anyone, and is for admins only", async () => {
      const db = await seed();
      const text = JSON.stringify(await adminOverview(actor, overviewDeps(db, "all"))).toLowerCase();
      for (const secret of ["anna", "bruno", "carla", "dino", "luca", "boss", "a.test", "name of", "aaaaaaaaaa"]) {
        expect(text).not.toContain(secret);
      }
      for (const role of ["editor", "author", "user", null]) {
        await expect(adminOverview({ role, userId: "x" }, overviewDeps(db))).rejects.toBeInstanceOf(NotAdminError);
      }
    });
  });
});
