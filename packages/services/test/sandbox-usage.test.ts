import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, sandboxUsageRepository, schema } from "@pylab/db";
import type { SandboxClient, SandboxHandle } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it, vi } from "vitest";
import {
  countingClient,
  NotAdminError,
  recordSandboxCreation,
  SANDBOX_MONTHLY_ALLOWANCE,
  sandboxAllowance,
  sandboxUsageOverview,
  sandboxUsageState,
} from "../src/index.ts";

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const log = () => ({ warn: vi.fn(), error: vi.fn() });
const december = new Date("2026-12-15T10:00:00Z");

describe("the monthly count of server sandboxes", () => {
  it("counts per UTC month, and a new month starts from zero", async () => {
    const db = await database();
    await sandboxUsageRepository.increment(db, december);
    await sandboxUsageRepository.increment(db, new Date("2026-12-31T23:59:59Z"));
    await sandboxUsageRepository.increment(db, new Date("2027-01-01T00:00:00Z"));
    expect(await sandboxUsageRepository.get(db, december)).toBe(2);
    expect(await sandboxUsageRepository.get(db, new Date("2027-01-15T00:00:00Z"))).toBe(1);
    expect(await sandboxUsageRepository.get(db, new Date("2027-02-01T00:00:00Z"))).toBe(0);
  });

  it("counts every sandbox the counting client creates, once, whatever the run does next", async () => {
    const db = await database();
    const inner: SandboxClient = { kind: "local", create: vi.fn(async () => ({}) as SandboxHandle) };
    const counted = countingClient(inner, () => recordSandboxCreation({ db, now: december, log: log() }));
    await counted.create({ timeoutMs: 1_000, memoryMb: 256, network: "none" } as never);
    await counted.create({ timeoutMs: 1_000, memoryMb: 256, network: "none" } as never);
    expect(inner.create).toHaveBeenCalledTimes(2);
    expect(await sandboxUsageRepository.get(db, december)).toBe(2);
    expect(counted.kind).toBe("local");
  });

  it("warns once at 80% and once at the allowance, and never throws", async () => {
    const db = await database();
    const out = log();
    const env = { SANDBOX_MONTHLY_ALLOWANCE: "10" };
    for (let i = 0; i < 12; i++) await recordSandboxCreation({ db, now: december, env, log: out });
    expect(out.warn).toHaveBeenCalledTimes(1);
    expect(out.warn.mock.calls[0]?.[0]).toContain("80%");
    expect(out.error).toHaveBeenCalledTimes(1);
    expect(out.error.mock.calls[0]?.[0]).toContain("allowance is reached");

    const broken = log();
    await expect(recordSandboxCreation({ db: {} as Db, log: broken })).resolves.toBeUndefined();
    expect(broken.error).toHaveBeenCalledTimes(1);
  });

  it("the allowance is Vercel Hobby's 5,000 unless the environment says otherwise", () => {
    expect(sandboxAllowance({})).toBe(SANDBOX_MONTHLY_ALLOWANCE);
    expect(sandboxAllowance({ SANDBOX_MONTHLY_ALLOWANCE: "20000" })).toBe(20_000);
    expect(sandboxAllowance({ SANDBOX_MONTHLY_ALLOWANCE: "0" })).toBe(SANDBOX_MONTHLY_ALLOWANCE);
    expect(sandboxAllowance({ SANDBOX_MONTHLY_ALLOWANCE: "lots" })).toBe(SANDBOX_MONTHLY_ALLOWANCE);
  });

  it("the state turns to warn at 80% and to over at the allowance", () => {
    expect(sandboxUsageState(3_999, 5_000)).toBe("ok");
    expect(sandboxUsageState(4_000, 5_000)).toBe("warn");
    expect(sandboxUsageState(4_999, 5_000)).toBe("warn");
    expect(sandboxUsageState(5_000, 5_000)).toBe("over");
  });

  it("the admin overview shows the month against the allowance, for admins only", async () => {
    const db = await database();
    const env = { SANDBOX_MONTHLY_ALLOWANCE: "5" };
    for (let i = 0; i < 4; i++) await sandboxUsageRepository.increment(db, december);
    expect(await sandboxUsageOverview({ role: "admin" }, { db, now: december, env })).toEqual({
      month: "2026-12",
      used: 4,
      allowance: 5,
      share: 0.8,
      state: "warn",
    });
    await expect(sandboxUsageOverview({ role: "user" }, { db, now: december, env })).rejects.toBeInstanceOf(
      NotAdminError,
    );
    await expect(sandboxUsageOverview({ role: null }, { db, now: december, env })).rejects.toBeInstanceOf(
      NotAdminError,
    );
  });
});
