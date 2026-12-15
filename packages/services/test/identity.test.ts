import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { exportMyData, getIdentity, saveIdentity, skipIdentityStep, suggestedName } from "../src/index.ts";

const anna = { userId: "user-a" };
const bruno = { userId: "user-b" };

async function database(): Promise<{ db: Db; pg: PGlite }> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values
    ('user-a', '', 'luca.rossi@a.test', true), ('user-b', 'Bruno', 'bruno@b.test', true), ('user-c', 'Carla', 'carla@c.test', true)`);
  await pg.exec("set role app_rls");
  return { db: owner as unknown as Db, pg };
}

describe("the first sign-in step (K1)", () => {
  it("is open for a new account and closed by saving", async () => {
    const { db } = await database();
    expect((await getIdentity(anna, db))?.completed).toBe(false);
    const saved = await saveIdentity(anna, { name: "  Luca  ", username: "luca_py", avatar: "rings" }, db);
    expect(saved).toMatchObject({
      ok: true,
      identity: { name: "Luca", username: "luca_py", avatar: "rings", completed: true },
    });
    expect((await getIdentity(anna, db))?.completed).toBe(true);
  });

  it("skips with the name from the address, a username made from it and the initials", async () => {
    const { db } = await database();
    const skipped = await skipIdentityStep(anna, db);
    expect(skipped).toEqual({
      name: "Luca",
      email: "luca.rossi@a.test",
      username: "luca_rossi",
      avatar: "initials",
      completed: true,
    });
    // A second call (a double click) changes nothing.
    expect(await skipIdentityStep(anna, db)).toEqual(skipped);
  });

  it("keeps the name an account already has when it skips", async () => {
    const { db } = await database();
    const skipped = await skipIdentityStep(bruno, db);
    expect(skipped).toMatchObject({ name: "Bruno", username: "bruno", completed: true });
  });

  it("suggests a name that passes the rules, whatever the address", async () => {
    expect(suggestedName("mario88@x.it")).toBe("Mario");
    expect(suggestedName("123@x.it")).toBe("Learner");
    expect(suggestedName(`${"a".repeat(64)}@x.it`)).toHaveLength(40);
    const { db, pg } = await database();
    await pg.exec(`update "user" set email = '${"b".repeat(60)}7@x.test', name = '' where id = 'user-a'`);
    const skipped = await skipIdentityStep(anna, db);
    expect(skipped?.name).toHaveLength(40);
    // That name can be saved again as it is, so the edit dialog is never stuck on a name the rules refuse.
    const again = await saveIdentity(anna, { name: skipped?.name ?? "", username: "anna_x", avatar: "initials" }, db);
    expect(again.ok).toBe(true);
  });

  it("makes a skipped username unique", async () => {
    const { db } = await database();
    await saveIdentity(bruno, { name: "Bruno", username: "Luca_Rossi", avatar: "initials" }, db);
    const skipped = await skipIdentityStep(anna, db);
    expect(skipped?.username).not.toBe("luca_rossi");
    expect(skipped?.username).toMatch(/^luca_rossi/);
  });

  it("never shows the step again after it was skipped or finished", async () => {
    const { db } = await database();
    await skipIdentityStep(anna, db);
    await saveIdentity(bruno, { name: "Bruno", username: "bruno", avatar: "dots" }, db);
    expect((await getIdentity(anna, db))?.completed).toBe(true);
    expect((await getIdentity(bruno, db))?.completed).toBe(true);
  });
});

describe("the rules of the three fields", () => {
  it("takes a display name of 1 to 40 characters and rejects the rest", async () => {
    const { db } = await database();
    const name = async (value: string) =>
      (await saveIdentity(anna, { name: value, username: "anna_x", avatar: "initials" }, db)).ok;
    expect(await name("")).toBe(false);
    expect(await name("   ")).toBe(false);
    expect(await name("A")).toBe(true);
    expect(await name("a".repeat(40))).toBe(true);
    expect(await name("a".repeat(41))).toBe(false);
    // A name is printed in emails: no web address in it.
    expect(await name("evil.example")).toBe(false);
  });

  it("takes a username of 3 to 20 letters, digits and underscores", async () => {
    const { db } = await database();
    const username = async (value: string) =>
      (await saveIdentity(anna, { name: "Anna", username: value, avatar: "initials" }, db)).ok;
    expect(await username("ab")).toBe(false);
    expect(await username("abc")).toBe(true);
    expect(await username("a".repeat(20))).toBe(true);
    expect(await username("a".repeat(21))).toBe(false);
    expect(await username("anna rossi")).toBe(false);
    expect(await username("anna-rossi")).toBe(false);
    expect(await username("anna.rossi")).toBe(false);
    expect(await username("Anna_Rossi_9")).toBe(true);
  });

  it("takes only an avatar of the set", async () => {
    const { db } = await database();
    const avatar = async (value: string) =>
      (await saveIdentity(anna, { name: "Anna", username: "anna_x", avatar: value }, db)).ok;
    expect(await avatar("moons")).toBe(true);
    expect(await avatar("initials")).toBe(true);
    expect(await avatar("https://example.com/me.png")).toBe(false);
    expect(await avatar("")).toBe(false);
  });
});

describe("a taken username", () => {
  it("is refused whatever the letter case, with two free proposals", async () => {
    const { db } = await database();
    await saveIdentity(bruno, { name: "Bruno", username: "Luca", avatar: "initials" }, db);
    const refused = await saveIdentity(anna, { name: "Luca", username: "luca", avatar: "initials" }, db);
    expect(refused).toEqual({ ok: false, error: "taken", suggestions: ["luca_py", "luca2"] });
    // Nothing was written for the person who was refused.
    expect((await getIdentity(anna, db))?.username).toBeNull();
    expect((await getIdentity(anna, db))?.completed).toBe(false);
  });

  it("proposes names that are free themselves", async () => {
    const { db } = await database();
    await saveIdentity(bruno, { name: "Bruno", username: "luca_py", avatar: "initials" }, db);
    await saveIdentity(anna, { name: "Anna", username: "luca", avatar: "initials" }, db);
    const refused = await saveIdentity(
      { userId: "user-c" },
      { name: "Carla", username: "LUCA", avatar: "initials" },
      db,
    );
    expect(refused).toMatchObject({ ok: false, error: "taken", suggestions: ["luca2", "luca_py2"] });
  });

  it("lets a person keep their own username when they change something else", async () => {
    const { db } = await database();
    await saveIdentity(bruno, { name: "Bruno", username: "bruno", avatar: "initials" }, db);
    const again = await saveIdentity(bruno, { name: "Bruno B.", username: "BRUNO", avatar: "wave" }, db);
    expect(again).toMatchObject({ ok: true, identity: { name: "Bruno B.", username: "BRUNO", avatar: "wave" } });
  });
});

describe("the data and the account", () => {
  it("is in the export with the other data", async () => {
    const { db } = await database();
    await saveIdentity(anna, { name: "Luca", username: "luca_py", avatar: "bars" }, db);
    const data = await exportMyData(anna, db);
    expect(data?.account).toMatchObject({ name: "Luca", username: "luca_py", avatar: "bars" });
    expect(data?.account.profileCompletedAt).toEqual(expect.any(String));
  });

  it("goes with the account, and the name is free again", async () => {
    const { db, pg } = await database();
    await saveIdentity(bruno, { name: "Bruno", username: "bruno", avatar: "initials" }, db);
    await pg.exec(`delete from "user" where id = 'user-b'`);
    expect(await getIdentity(bruno, db)).toBeNull();
    const taken = await saveIdentity(anna, { name: "Anna", username: "bruno", avatar: "initials" }, db);
    expect(taken.ok).toBe(true);
  });
});
