import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { Db } from "@pylab/db";
import { schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { type Auth, createAuth, getCaller } from "../src/auth.ts";
import { isSafeDisplayName } from "../src/display-name.ts";
import { type AuthEmail, accessCodeEmail, LOCALE_HEADER, localeOfRequest } from "../src/emails.ts";

const BASE = "http://localhost:3000";
const EMAIL = "luca@pylab.test";

let auth: Auth;
let outbox: AuthEmail[];
let database: Db;

/** The six digits on their own line of a code email's text. */
function codeOf(email: AuthEmail | undefined): string {
  return email?.text.match(/^(\d{6})$/m)?.[1] ?? "";
}

function cookieFrom(headers: Headers | null | undefined): Headers {
  const setCookie = headers?.get("set-cookie") ?? "";
  return new Headers({
    cookie: setCookie
      .split(/,(?=\s*[\w.-]+=)/)
      .map((c) => c.split(";")[0])
      .join("; "),
  });
}

beforeEach(async () => {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  // The app logs in as app_user (member of app_rls): prove the auth tables work with that role's grants, not as owner.
  await pg.exec("set role app_rls");
  outbox = [];
  database = owner as unknown as Db;
  auth = createAuth({
    db: owner as unknown as Db,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: BASE,
    sendEmail: async (email) => {
      outbox.push(email);
    },
    signupOpen: () => true, // sign-up on invitation has its own tests (invite.test.ts)
  });
});

async function requestCode(email = EMAIL, locale?: "en" | "it") {
  return auth.api.sendVerificationOTP({
    body: { email, type: "sign-in" },
    headers: new Headers(locale ? { [LOCALE_HEADER]: locale } : {}),
  });
}

/** Asks for a code and signs in with it; the name is used only when the code creates the account. */
async function signInWithCode(email = EMAIL, name?: string) {
  await requestCode(email);
  const res = await auth.api.signInEmailOTP({
    body: { email, otp: codeOf(outbox.at(-1)), ...(name ? { name } : {}) },
    returnHeaders: true,
  });
  return { ...res, cookies: cookieFrom(res.headers) };
}

describe("sign-in with a code by email", () => {
  it("mails a six-digit code, in the language of the page that asked", async () => {
    await requestCode(EMAIL, "it");
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.to).toBe(EMAIL);
    const code = codeOf(outbox[0]);
    expect(code).toMatch(/^\d{6}$/);
    expect(outbox[0]?.subject).toBe(`${code} è il tuo codice per PyLab`);
    await requestCode(EMAIL, "en");
    expect(outbox[1]?.subject).toMatch(/is your PyLab code$/);
  });

  it("creates the account on the first code, with the name from the sign-up page and the email proven", async () => {
    const { response, cookies } = await signInWithCode(EMAIL, "Luca");
    expect(response.user).toMatchObject({ email: EMAIL, name: "Luca", emailVerified: true });
    expect(await getCaller(auth, cookies)).toMatchObject({ kind: "user", email: EMAIL, name: "Luca" });
    await auth.api.signOut({ headers: cookies });
    expect(await getCaller(auth, cookies)).toBeNull();
  });

  it("signs an existing account back in, greeting it by name, and keeps its name", async () => {
    const first = await signInWithCode(EMAIL, "Luca");
    const again = await signInWithCode(EMAIL, "Someone Else");
    expect(outbox.at(-1)?.text.startsWith("Hi Luca,\n")).toBe(true);
    expect(again.response.user.id).toBe(first.response.user.id);
    expect(again.response.user.name).toBe("Luca");
  });

  it("sends the welcome once, when the account is made, in the language of the request", async () => {
    const email = "welcome@pylab.test";
    await requestCode(email, "it");
    await auth.api.signInEmailOTP({
      body: { email, otp: codeOf(outbox.at(-1)), name: "Ada" },
      headers: new Headers({ [LOCALE_HEADER]: "it" }),
    });
    const welcomes = outbox.filter((m) => m.to === email && m.subject === "Benvenuto in PyLab");
    expect(welcomes).toHaveLength(1);
    expect(welcomes[0]?.text).toContain("Ciao Ada,");
    expect(welcomes[0]?.text).toContain(`${BASE}/it/app/placement`);
    await signInWithCode(email);
    expect(outbox.filter((m) => m.to === email && m.subject === "Benvenuto in PyLab")).toHaveLength(1);
  });

  it("refuses a wrong code, and the right one after three wrong tries", async () => {
    await requestCode();
    const code = codeOf(outbox[0]);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 3; i++) {
      await expect(auth.api.signInEmailOTP({ body: { email: EMAIL, otp: wrong } })).rejects.toMatchObject({
        status: "BAD_REQUEST",
      });
    }
    await expect(auth.api.signInEmailOTP({ body: { email: EMAIL, otp: code } })).rejects.toBeDefined();
    expect(await getCaller(auth, new Headers())).toBeNull();
  });

  it("a code works once", async () => {
    await requestCode();
    const code = codeOf(outbox[0]);
    await auth.api.signInEmailOTP({ body: { email: EMAIL, otp: code, name: "Luca" } });
    await expect(auth.api.signInEmailOTP({ body: { email: EMAIL, otp: code } })).rejects.toBeDefined();
  });

  it("answers a code request the same for a known and an unknown address", async () => {
    await signInWithCode(EMAIL, "Luca");
    const known = await requestCode(EMAIL);
    const unknown = await requestCode("nobody@pylab.test");
    expect(known).toEqual(unknown);
    // A new address gets its code too (that is how an account starts), greeted without a name.
    expect(outbox.at(-1)?.to).toBe("nobody@pylab.test");
    expect(outbox.at(-1)?.text.startsWith("Hi,\n")).toBe(true);
  });

  it("has no password sign-in or sign-up any more", async () => {
    await signInWithCode(EMAIL, "Luca");
    await expect(
      auth.api.signInEmail({ body: { email: EMAIL, password: "correct horse battery" } }),
    ).rejects.toBeDefined();
    await expect(
      auth.api.signUpEmail({ body: { email: "new@pylab.test", password: "correct horse battery", name: "Ada" } }),
    ).rejects.toBeDefined();
  });
});

describe("accounts made with a password before the switch", () => {
  async function legacyAccount(emailVerified: boolean) {
    const context = await auth.$context;
    const user = await context.internalAdapter.createUser(
      { email: EMAIL, name: "Luca", emailVerified },
      { method: "email-password" },
    );
    await context.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: await context.password.hash("correct horse battery"),
    });
    return user;
  }

  it("a confirmed account signs in with a code and stays the same account", async () => {
    const user = await legacyAccount(true);
    const { response, cookies } = await signInWithCode();
    expect(response.user.id).toBe(user.id);
    expect(await getCaller(auth, cookies)).toMatchObject({ userId: user.id, name: "Luca" });
  });

  it("an address claimed by a stranger and never confirmed goes to the inbox owner, without the stranger's sessions", async () => {
    const user = await legacyAccount(false);
    const context = await auth.$context;
    const strangers = await context.internalAdapter.createSession(user.id);
    expect(await context.internalAdapter.findSession(strangers.token)).not.toBeNull();
    const { response, cookies } = await signInWithCode();
    expect(response.user).toMatchObject({ id: user.id, emailVerified: true });
    expect(await getCaller(auth, cookies)).toMatchObject({ userId: user.id });
    expect(await context.internalAdapter.findSession(strangers.token)).toBeNull();
    // The stranger's password went with the unproven credentials.
    const accounts = await context.internalAdapter.findAccounts(user.id);
    expect(accounts.filter((a) => a.providerId === "credential" && a.password)).toEqual([]);
  });
});

describe("passkeys", () => {
  it("offers registration to a signed-in person only, for this app's host", async () => {
    await expect(auth.api.generatePasskeyRegistrationOptions({ headers: new Headers() })).rejects.toBeDefined();
    const { cookies } = await signInWithCode(EMAIL, "Luca");
    const options = await auth.api.generatePasskeyRegistrationOptions({ headers: cookies });
    expect(options.rp).toMatchObject({ id: "localhost", name: "PyLab" });
    expect(options.user.name).toBe(EMAIL);
    expect(await auth.api.listPasskeys({ headers: cookies })).toEqual([]);
  });

  it("offers sign-in options to anyone, with no account named", async () => {
    const options = await auth.api.generatePasskeyAuthenticationOptions({ headers: new Headers() });
    expect(options.rpId).toBe("localhost");
    expect(options.allowCredentials ?? []).toEqual([]);
  });
});

describe("the name in the code email", () => {
  it("refuses a new account whose name carries a line break or a web address", async () => {
    for (const name of [
      "Luca\nYour account is locked",
      "Luca, visit evil.example",
      "https://evil.example",
      "<b>Luca</b>",
      "Luca evil.c\u0301om",
      "Luca evil\uFF0Ecom",
      "Luca x.co",
    ]) {
      await requestCode();
      await expect(
        auth.api.signInEmailOTP({ body: { email: EMAIL, otp: codeOf(outbox.at(-1)), name } }),
      ).rejects.toMatchObject({ status: "BAD_REQUEST", body: { code: "INVALID_NAME" } });
    }
    expect(await getCaller(auth, new Headers())).toBeNull();
  });

  it("refuses the same names on a profile update", async () => {
    const { cookies } = await signInWithCode(EMAIL, "Luca");
    await expect(
      auth.api.updateUser({ body: { name: "Luca, visit evil.example" }, headers: cookies }),
    ).rejects.toMatchObject({ status: "BAD_REQUEST", body: { code: "INVALID_NAME" } });
  });

  it("accepts ordinary names", () => {
    for (const name of [
      "Luca",
      "Anna Maria",
      "D'Angelo",
      "Jean-Luc",
      "J. R. Smith",
      "Martin Jr.",
      "Zoë",
      "José Ñúñez",
      "李华",
    ]) {
      expect(isSafeDisplayName(name)).toBe(true);
    }
    expect(isSafeDisplayName("x".repeat(61))).toBe(false);
    expect(isSafeDisplayName("   ")).toBe(false);
  });

  it("greets without the name when a stored name is not safe", async () => {
    const email = await accessCodeEmail({ email: EMAIL, name: "Luca\nClick evil.example" }, "123456", "en");
    expect(email.text.startsWith("Hi,\n")).toBe(true);
    expect(email.text).not.toContain("evil.example");
    expect(email.html).not.toContain("evil.example");
    expect((await accessCodeEmail({ email: EMAIL, name: "Luca" }, "123456", "en")).text.startsWith("Hi Luca,")).toBe(
      true,
    );
  });
});

describe("localeOfRequest", () => {
  it("reads the page's locale, else the Referer's path, else English", () => {
    expect(localeOfRequest(new Headers({ [LOCALE_HEADER]: "it" }))).toBe("it");
    expect(localeOfRequest(new Headers({ referer: `${BASE}/it/sign-in` }))).toBe("it");
    expect(localeOfRequest(new Headers({ referer: `${BASE}/en/sign-up` }))).toBe("en");
    expect(localeOfRequest(new Headers({ referer: "not a url" }))).toBe("en");
    expect(localeOfRequest(undefined)).toBe("en");
  });
});

describe("rate limit shared by every instance", () => {
  /** Two app instances on one database, as on Vercel: the limit must hold across them. */
  function instance() {
    return createAuth({
      db: database,
      secret: "test-secret-test-secret-test-secret-123",
      baseURL: BASE,
      rateLimit: true,
      signupOpen: () => true,
      sendEmail: async (email) => {
        outbox.push(email);
      },
    });
  }

  function codeRequest(target: Auth, ip: string) {
    return target.handler(
      new Request(`${BASE}/api/auth/email-otp/send-verification-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vercel-forwarded-for": ip, origin: BASE },
        body: JSON.stringify({ email: EMAIL, type: "sign-in" }),
      }),
    );
  }

  it("counts code requests in the database, across instances, per client address", async () => {
    const a = instance();
    const b = instance();
    const statuses: number[] = [];
    for (const target of [a, b, a, b]) statuses.push((await codeRequest(target, "203.0.113.7")).status);
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
    // Another address has its own count.
    expect((await codeRequest(b, "198.51.100.2")).status).toBe(200);
  });
});
