import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, schema } from "@pylab/db";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { consumeDailyQuota, consumeTutorMessage, DAILY_LIMITS, dailyLimit } from "../src/index.ts";

const anna = { userId: "user-a" };
const quiet = { error: () => {}, warn: () => {} };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

describe("daily usage limits", () => {
  it("allow up to the cap, then refuse, and start again the next UTC day", async () => {
    const db = await database();
    const env = { AI_DAILY_LIMIT_SERVER_RUN: "2" };
    const at = new Date("2026-12-11T20:00:00Z");
    const use = (now: Date) => consumeDailyQuota(anna, "server_run", { db, env, now, log: quiet });
    expect(await use(at)).toEqual({ allowed: true, used: 1, limit: 2 });
    expect(await use(at)).toEqual({ allowed: true, used: 2, limit: 2 });
    expect(await use(at)).toEqual({ allowed: false, used: 3, limit: 2 });
    expect((await use(new Date("2026-12-12T00:01:00Z"))).allowed).toBe(true);
  });

  it("read each cap from AI_DAILY_LIMIT_<KIND>, else the default", () => {
    expect(dailyLimit("tutor_message", {})).toBe(DAILY_LIMITS.tutor_message);
    expect(dailyLimit("tutor_message", { AI_DAILY_LIMIT_TUTOR_MESSAGE: "40" })).toBe(40);
    expect(dailyLimit("tutor_message", { AI_DAILY_LIMIT_TUTOR_MESSAGE: "lots" })).toBe(DAILY_LIMITS.tutor_message);
    expect(dailyLimit("exercise_draft", { AI_DAILY_LIMIT_EXERCISE_DRAFT: "0" })).toBe(0);
  });

  it("give every beta account the full tutor cap, without reading any subscription", async () => {
    const db = await database();
    const at = new Date("2026-12-11T10:00:00Z");
    expect(await consumeTutorMessage(anna, { db, now: at, log: quiet, mode: "beta" })).toMatchObject({
      allowed: true,
      limit: 50,
    });
  });

  it("once billing opens, give the tutor 10 messages a day without a plan and 50 with one", async () => {
    const db = await database();
    const at = new Date("2026-12-11T10:00:00Z");
    const opts = { db, now: at, log: quiet, mode: "subscription" as const };
    for (let i = 0; i < 10; i += 1) expect((await consumeTutorMessage(anna, opts)).allowed).toBe(true);
    expect(await consumeTutorMessage(anna, opts)).toMatchObject({ allowed: false, limit: 10 });
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user', 'user-a', true)`);
      await tx.execute(
        sql`insert into subscriptions (user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_end, synced_at)
            values ('user-a', 'cus_1', 'sub_1', 'monthly', 'active', '2027-01-11T10:00:00Z', now())`,
      );
    });
    expect(await consumeTutorMessage(anna, opts)).toMatchObject({
      allowed: true,
      used: 1,
      limit: 50,
    });
  });

  it("allow the call when the counter cannot be written, and log it", async () => {
    const errors: string[] = [];
    const broken = {
      transaction: async () => {
        throw new Error('relation "daily_usage" does not exist');
      },
    } as unknown as Db;
    const decision = await consumeDailyQuota(anna, "tutor_message", {
      db: broken,
      log: { error: (line: string) => errors.push(line), warn: () => {} },
    });
    expect(decision.allowed).toBe(true);
    expect(errors).toHaveLength(1);
  });
});
