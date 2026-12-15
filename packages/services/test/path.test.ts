import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, lessonProgressRepository, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, describe, expect, it, vi } from "vitest";
import { changePath, getPathOverview, PracticeError, pathChoices, startPath } from "../src/index.ts";

const anna = { userId: "user-a" };
const bruno = { userId: "user-b" };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values
    ('user-a', 'Anna', 'anna@a.test', true), ('user-b', 'Bruno', 'bruno@b.test', true)`);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

describe("the Path page (D1, D2)", () => {
  it("has no path before the placement test or Start from P1 (D1-empty)", async () => {
    const db = await database();
    expect(await getPathOverview(anna, { db })).toEqual({ path: null, completed: [], earnedBand: null });
  });

  it("offers every path, only those with lessons as a choice", () => {
    const choices = pathChoices();
    expect(choices.map((choice) => choice.path)).toEqual(["P1_P2", "P2_P3", "P3_P4", "P4_P5", "P5_TOP"]);
    expect(choices.filter((choice) => choice.path !== "P5_TOP").every((choice) => choice.ready)).toBe(true);
    expect(choices.find((choice) => choice.path === "P5_TOP")?.ready).toBe(false);
  });

  it("changes path keeping the lessons finished, and goes back to find them", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    await lessonProgressRepository.advance(db, anna.userId, "p1-m1-l1", 4, true);
    const before = await getPathOverview(anna, { db });
    expect(before.completed).toEqual(["p1-m1-l1"]);
    expect(await changePath(anna, "P2_P3", { db })).toBe("P2_P3");
    const moved = await getPathOverview(anna, { db });
    expect(moved.path).toBe("P2_P3");
    expect(moved.completed).toEqual(before.completed);
    expect(await changePath(anna, "P1_P2", { db })).toBe("P1_P2");
    expect((await getPathOverview(anna, { db })).completed).toEqual(before.completed);
    // Only Anna's profile moved.
    expect((await getPathOverview(bruno, { db })).path).toBeNull();
  });

  it("refuses no path at all", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    await expect(changePath(anna, "P9_P10" as never, { db })).rejects.toBeInstanceOf(PracticeError);
    expect((await getPathOverview(anna, { db })).path).toBe("P1_P2");
  });
});

describe("a path whose lessons are not written yet", () => {
  afterEach(() => {
    vi.doUnmock("@pylab/curriculum");
    vi.resetModules();
  });

  it("is not offered as a choice and cannot be chosen", async () => {
    // Every band up to P4 is written: a band without lessons is simulated by leaving P4 out of the curriculum.
    vi.resetModules();
    vi.doMock("@pylab/curriculum", async (importOriginal) => {
      const original = await importOriginal<typeof import("@pylab/curriculum")>();
      return { ...original, MODULES: original.MODULES.filter((module) => module.band !== "P4") };
    });
    const services = await import("../src/index.ts");
    expect(services.pathChoices().find((choice) => choice.path === "P4_P5")?.ready).toBe(false);
    const db = await database();
    await services.startPath(anna, "P1_P2", { db });
    await expect(services.changePath(anna, "P4_P5", { db })).rejects.toMatchObject({ code: "not_reachable" });
    expect((await services.getPathOverview(anna, { db })).path).toBe("P1_P2");
  });
});
