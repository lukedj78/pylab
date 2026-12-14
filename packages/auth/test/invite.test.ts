import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { Db } from "@pylab/db";
import { schema, signupRepository } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { roleCan } from "../src/access.ts";
import { type Auth, createAuth, INVITE_ONLY } from "../src/auth.ts";
import type { AuthEmail } from "../src/emails.ts";

const ROOT = "luca@pylab.test";
const GUEST = "guest@pylab.test";

let auth: Auth;
let outbox: AuthEmail[];
let db: Db;
let open: boolean;

const codeOf = (email: AuthEmail | undefined) => email?.text.match(/^(\d{6})$/m)?.[1] ?? "";

beforeEach(async () => {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec("set role app_rls");
  outbox = [];
  open = false;
  db = owner as unknown as Db;
  auth = createAuth({
    db,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: "http://localhost:3000",
    sendEmail: async (email) => {
      outbox.push(email);
    },
    rootAdmins: () => [ROOT],
    signupOpen: () => open,
  });
});

const requestCode = (email: string) => auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });
const signIn = async (email: string) => {
  await requestCode(email);
  return auth.api.signInEmailOTP({ body: { email, otp: codeOf(outbox.at(-1)), name: "Guest" } });
};

describe("sign-up on invitation", () => {
  it("sends no code to an address that is not admitted, and says why", async () => {
    await expect(requestCode(GUEST)).rejects.toMatchObject({ body: { code: INVITE_ONLY } });
    expect(outbox).toHaveLength(0);
  });

  it("refuses the sign-in too when the code was asked for before the rule", async () => {
    open = true;
    await requestCode(GUEST);
    const otp = codeOf(outbox.at(-1));
    open = false;
    await expect(auth.api.signInEmailOTP({ body: { email: GUEST, otp, name: "Guest" } })).rejects.toMatchObject({
      body: { code: INVITE_ONLY },
    });
    const users = await db.select().from(schema.user);
    expect(users).toHaveLength(0);
  });

  it("always lets a root admin in", async () => {
    const result = await signIn(ROOT);
    expect(result.user.email).toBe(ROOT);
  });

  it("lets an address in once an invite was used for it (any letter case), and not a second address with the same invite", async () => {
    const invite = await signupRepository.createInvite(db, {
      createdBy: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(await signupRepository.claimInvite(db, invite.code, " Guest@PyLab.test ")).toBe("claimed");
    expect(await signupRepository.claimInvite(db, invite.code, "other@pylab.test")).toBe("invalid");
    await signIn(GUEST);
    await expect(requestCode("other@pylab.test")).rejects.toMatchObject({ body: { code: INVITE_ONLY } });
  });

  it("never asks someone who already has an account", async () => {
    open = true;
    await signIn(GUEST);
    open = false;
    await expect(requestCode(GUEST)).resolves.toBeDefined();
    // code, welcome (the account is made), code
    expect(outbox).toHaveLength(3);
  });

  it("stays open with SIGNUP_MODE=open", async () => {
    open = true;
    await expect(signIn(GUEST)).resolves.toBeDefined();
  });

  it("gives the invite permission to admins only", () => {
    expect(roleCan("admin", { invite: ["manage"] })).toBe(true);
    expect(roleCan("editor", { invite: ["manage"] })).toBe(false);
    expect(roleCan(null, { invite: ["manage"] })).toBe(false);
  });
});
