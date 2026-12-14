import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { migrationStatus, roleKeepsRls } from "../src/status.ts";
import { testDatabase } from "./db.ts";

const journal = {
  entries: [
    { idx: 1, when: 200, tag: "0001_b" },
    { idx: 0, when: 100, tag: "0000_a" },
    { idx: 2, when: 300, tag: "0002_c" },
  ],
};

describe("migrationStatus", () => {
  it("lists every migration as pending on a fresh database", () => {
    expect(migrationStatus(journal, null)).toEqual({ applied: [], pending: ["0000_a", "0001_b", "0002_c"] });
  });

  it("splits at the newest applied migration, in journal order", () => {
    expect(migrationStatus(journal, 200)).toEqual({ applied: ["0000_a", "0001_b"], pending: ["0002_c"] });
    expect(migrationStatus(journal, 300).pending).toEqual([]);
  });

  it("finds nothing pending on a database migrated from this repository", async () => {
    const { pg } = await testDatabase();
    await pg.exec("reset role"); // drizzle's ledger belongs to the owner, as on Neon
    const { rows } = await pg.query<{ last: string }>(
      "select max(created_at)::text as last from drizzle.__drizzle_migrations",
    );
    const real = JSON.parse(readFileSync(new URL("../migrations/meta/_journal.json", import.meta.url), "utf8"));
    expect(migrationStatus(real, Number(rows[0]?.last)).pending).toEqual([]);
  });
});

describe("roleKeepsRls", () => {
  it("accepts app_user and refuses an owner that bypasses row-level security", () => {
    expect(roleKeepsRls({ user: "app_user", superuser: false, bypassRls: false })).toBe(true);
    expect(roleKeepsRls({ user: "neondb_owner", superuser: false, bypassRls: true })).toBe(false);
    expect(roleKeepsRls({ user: "postgres", superuser: true, bypassRls: false })).toBe(false);
  });
});
