import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, schema, withUser } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { getModuleDone, startPath } from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const anna = { userId: "user-a" };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const first = fake.modules[0];
if (!first) throw new Error("no module");
const steps = [...first.lessons, first.project];

async function complete(
  db: Db,
  ids: readonly string[],
  extra: Partial<{ hints: Record<string, number>; shown: string[] }> = {},
) {
  const at = new Date("2026-12-14T10:00:00Z");
  for (const id of ids) {
    await withUser(db, anna.userId, (tx) =>
      tx.insert(schema.lessonProgress).values({
        userId: anna.userId,
        lessonId: id,
        step: 99,
        completedAt: at,
        hints: id === ids[0] ? (extra.hints ?? {}) : {},
        solutionShown: id === ids[0] ? (extra.shown ?? []) : [],
      }),
    );
  }
}

describe("getModuleDone", () => {
  it("is null for a lesson that is not the last step of its module, and while the module is not whole", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    await complete(
      db,
      steps.slice(0, -1).map((step) => step.id),
    );
    expect(await getModuleDone(anna, steps[0]?.id ?? "", { db })).toBeNull();
    expect(await getModuleDone(anna, first.project.id, { db })).toBeNull();
  });

  it("counts the module from the stored progress and reads what the learner can do from the curriculum", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    await complete(
      db,
      steps.map((step) => step.id),
      { hints: { x: 2 }, shown: ["y"] },
    );
    const done = await getModuleDone(anna, first.project.id, { db });
    expect(done).not.toBeNull();
    expect(done?.module.id).toBe(first.id);
    expect(done?.lessons).toBe(first.lessons.length);
    expect(done?.steps).toHaveLength(first.lessons.length + 1);
    expect(done?.steps.at(-1)?.project).toBe(true);
    expect(done?.minutes).toBe(steps.reduce((sum, step) => sum + step.minutes, 0));
    expect(done?.helpsUsed).toBe(3);
    expect(done?.canDo.length).toBeGreaterThan(0);
    for (const entry of done?.canDo ?? []) expect(entry.it.length).toBeGreaterThan(0);
    expect(done?.trail[0]).toMatchObject({ status: "done", fill: 100 });
    expect(done?.next?.id).toBe(fake.modules[1]?.id);
    expect(done?.next?.firstStep).toBe(fake.modules[1]?.lessons[0]?.id);
  });
});
