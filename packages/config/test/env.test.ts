import { describe, expect, it } from "vitest";
import {
  examFixturesOn,
  readAccessMode,
  readAdminEnv,
  readAuthEnv,
  readBillingEnv,
  readEnv,
  readPaymentsProvider,
  readSandboxEnv,
  readServerEnv,
  readTrustedPythonEnv,
  trustedPythonUrl,
} from "../src/index.ts";

const secret = "x".repeat(32);

describe("environment", () => {
  it("defaults NODE_ENV and requires DATABASE_URL on the server", () => {
    expect(readEnv({}).NODE_ENV).toBe("development");
    expect(() => readServerEnv({})).toThrow(/DATABASE_URL/);
    expect(readServerEnv({ DATABASE_URL: "postgres://x" }).DATABASE_URL).toBe("postgres://x");
  });

  it("requires the auth secret, and Resend only in production", () => {
    expect(() => readAuthEnv({ BETTER_AUTH_SECRET: "short" })).toThrow(/32 characters/);
    expect(readAuthEnv({ BETTER_AUTH_SECRET: secret }).RESEND_API_KEY).toBeUndefined();
    expect(() => readAuthEnv({ NODE_ENV: "production", BETTER_AUTH_SECRET: secret })).toThrow(/RESEND_API_KEY/);
    expect(() => readAuthEnv({ NODE_ENV: "production", BETTER_AUTH_SECRET: secret, RESEND_API_KEY: "re_1" })).toThrow(
      /EMAIL_FROM/,
    );
  });

  it("accepts only Stripe test keys", () => {
    expect(() => readBillingEnv({ STRIPE_SECRET_KEY: "sk_live_1", STRIPE_WEBHOOK_SECRET: "whsec_1" })).toThrow(
      /test key/,
    );
    expect(readBillingEnv({ STRIPE_SECRET_KEY: "sk_test_1", STRIPE_WEBHOOK_SECRET: "whsec_1" })).toBeTruthy();
  });

  it("keeps payments off and access in beta unless told otherwise", () => {
    expect(readPaymentsProvider({})).toBe("none");
    expect(readPaymentsProvider({ PAYMENTS_PROVIDER: " " })).toBe("none");
    expect(readPaymentsProvider({ PAYMENTS_PROVIDER: "mock" })).toBe("mock");
    expect(readAccessMode({})).toBe("beta");
    expect(readAccessMode({ ACCESS_MODE: "anything" })).toBe("beta");
    expect(readAccessMode({ ACCESS_MODE: " Subscription " })).toBe("subscription");
  });

  it("is invite-only by default and reads the root admins without case", () => {
    expect(readAdminEnv({})).toMatchObject({ SIGNUP_MODE: "invite", ADMIN_EMAILS: [] });
    expect(readAdminEnv({ SIGNUP_MODE: "OPEN", ADMIN_EMAILS: " Luca@Example.com, ,b@c.it" })).toMatchObject({
      SIGNUP_MODE: "open",
      ADMIN_EMAILS: ["luca@example.com", "b@c.it"],
    });
  });
});

describe("readSandboxEnv", () => {
  it("defaults to Vercel with 5 s and 128 MB", () => {
    expect(readSandboxEnv({})).toMatchObject({
      SANDBOX_PROVIDER: "vercel",
      SANDBOX_TIMEOUT_MS: 5_000,
      SANDBOX_MEMORY_MB: 128,
    });
  });

  it("refuses the local runner in production", () => {
    expect(() => readSandboxEnv({ NODE_ENV: "production", SANDBOX_PROVIDER: "local" })).toThrow("not in production");
    // The e2e server (`next start`) may use python3, never on Vercel.
    const e2e = { NODE_ENV: "production", SANDBOX_PROVIDER: "local", SANDBOX_LOCAL_E2E: "1" } as const;
    expect(readSandboxEnv(e2e).SANDBOX_PROVIDER).toBe("local");
    expect(() => readSandboxEnv({ ...e2e, VERCEL: "1" })).toThrow("not in production");
  });

  it("needs Vercel credentials in production, all three together", () => {
    expect(() => readSandboxEnv({ NODE_ENV: "production" })).toThrow("VERCEL_OIDC_TOKEN");
    expect(() => readSandboxEnv({ VERCEL_TOKEN: "t" })).toThrow("together");
    expect(readSandboxEnv({ NODE_ENV: "production", VERCEL_OIDC_TOKEN: "oidc" })).toBeTruthy();
    expect(
      readSandboxEnv({ NODE_ENV: "production", VERCEL_TEAM_ID: "a", VERCEL_PROJECT_ID: "b", VERCEL_TOKEN: "c" }),
    ).toBeTruthy();
  });

  it("ignores the project and team ids Vercel injects into a deployment: without a token the sandbox uses OIDC", () => {
    const production = { NODE_ENV: "production", VERCEL: "1", VERCEL_OIDC_TOKEN: "oidc" };
    expect(readSandboxEnv({ ...production, VERCEL_PROJECT_ID: "prj_1" })).toBeTruthy();
    expect(readSandboxEnv({ ...production, VERCEL_PROJECT_ID: "prj_1", VERCEL_TEAM_ID: "team_1" })).toBeTruthy();
    // ...but they do not stand in for credentials: no token and no OIDC token is still a configuration error.
    expect(() => readSandboxEnv({ NODE_ENV: "production", VERCEL_PROJECT_ID: "prj_1" })).toThrow("VERCEL_OIDC_TOKEN");
    // A token with one of the two ids missing is still refused.
    expect(() => readSandboxEnv({ ...production, VERCEL_TOKEN: "t", VERCEL_PROJECT_ID: "prj_1" })).toThrow("together");
  });

  it("on Vercel the OIDC token comes with each request, not from the environment", () => {
    expect(readSandboxEnv({ NODE_ENV: "production", VERCEL: "1" })).toMatchObject({ SANDBOX_PROVIDER: "vercel" });
    expect(readSandboxEnv({ NODE_ENV: "production", VERCEL: "1", VERCEL_PROJECT_ID: "prj_1" })).toBeTruthy();
    // Off Vercel there is no header: the variable or explicit credentials are needed.
    expect(() => readSandboxEnv({ NODE_ENV: "production" })).toThrow("VERCEL_OIDC_TOKEN");
  });

  it("refuses limits outside the sandbox's own caps", () => {
    expect(() => readSandboxEnv({ SANDBOX_TIMEOUT_MS: "60000" })).toThrow();
  });
});

describe("examFixturesOn", () => {
  it("is on only with EXAM_FIXTURES_E2E=1 and never on Vercel", () => {
    expect(examFixturesOn({})).toBe(false);
    expect(examFixturesOn({ EXAM_FIXTURES_E2E: "0" })).toBe(false);
    expect(examFixturesOn({ EXAM_FIXTURES_E2E: "1" })).toBe(true);
    expect(examFixturesOn({ EXAM_FIXTURES_E2E: "1", VERCEL: "1" })).toBe(false);
  });
});

describe("the trusted Python function (#7)", () => {
  const vercel = { VERCEL: "1", BETTER_AUTH_SECRET: "s".repeat(32), VERCEL_DEPLOYMENT_ID: "dpl_1" };

  it("is python3 on the machine off Vercel", () => {
    expect(trustedPythonUrl(readTrustedPythonEnv({}))).toBeNull();
  });

  it("is called on the production domain in production, and on its own URL in a preview", () => {
    const production = { ...vercel, VERCEL_ENV: "production", VERCEL_URL: "pylab-abc.vercel.app" };
    expect(trustedPythonUrl(readTrustedPythonEnv({ ...production, BETTER_AUTH_URL: "https://pylab.example" }))).toBe(
      "https://pylab.example/api/trusted_python",
    );
    expect(
      trustedPythonUrl(readTrustedPythonEnv({ ...production, VERCEL_PROJECT_PRODUCTION_URL: "pylab.example" })),
    ).toBe("https://pylab.example/api/trusted_python");
    const preview = {
      ...vercel,
      VERCEL_ENV: "preview",
      VERCEL_URL: "pylab-git-x.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "pylab.example",
    };
    expect(trustedPythonUrl(readTrustedPythonEnv(preview))).toBe("https://pylab-git-x.vercel.app/api/trusted_python");
  });

  it("needs the signing secret and the deployment id on Vercel", () => {
    expect(() => readTrustedPythonEnv({ VERCEL: "1", VERCEL_URL: "x.vercel.app" })).toThrow();
  });
});
