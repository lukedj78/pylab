import { z } from "zod";

/** Environment variables shared by every app and package. Parse once at startup; never read process.env elsewhere. */
export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type Env = z.infer<typeof envSchema>;

export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  return envSchema.parse(source);
}

/**
 * What the server needs at runtime. Read lazily (on the first request or script run), never at import or build time:
 * `next build` must not need a database.
 */
export const serverEnvSchema = envSchema.extend({
  /** Postgres connection string (pooled). May be the owner: withUser switches to app_rls, so RLS applies. */
  DATABASE_URL: z.string().min(1, "DATABASE_URL is not set"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function readServerEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  return serverEnvSchema.parse(source);
}

/**
 * What sign-in needs (Better Auth + Resend), read lazily like the server env. Outside production a missing Resend key
 * is allowed: emails are then printed to the server console (or redirected to RESEND_DEV_TO when it is set).
 */
export const authEnvSchema = envSchema
  .extend({
    /** At least 32 characters: `openssl rand -base64 32`. Signs session cookies and verification tokens. */
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    /** The app's public URL. Unset on Vercel previews: the deployment URL (VERCEL_URL) is used instead. */
    BETTER_AUTH_URL: z.url().optional(),
    VERCEL_URL: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    /** Sender, e.g. "PyLab <noreply@example.com>", on a domain verified in Resend (EU region). */
    EMAIL_FROM: z.string().optional(),
    /** Outside production every email goes to this address instead of the real recipient; empty = console. */
    RESEND_DEV_TO: z.string().optional(),
    /**
     * End-to-end tests only (apps/web/playwright.config.ts): outside production, each email printed to the console is
     * also appended to this file as one JSON line, so a test can read the sign-in code. Ignored in production.
     */
    EMAIL_OUTBOX_FILE: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "production") return;
    if (!env.RESEND_API_KEY)
      ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "required in production" });
    if (!env.EMAIL_FROM) ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "required in production" });
  });

export type AuthEnv = z.infer<typeof authEnvSchema>;

export function readAuthEnv(source: Record<string, string | undefined> = process.env): AuthEnv {
  return authEnvSchema.parse(source);
}

/**
 * What payments need (Stripe, test mode only: founder-playbook D11), read lazily on the first billing action. A live
 * key is refused here and again by the gateway. Get the keys at https://dashboard.stripe.com/test/apikeys; the
 * webhook secret comes from `stripe listen` locally, or from the endpoint created in the dashboard.
 */
export const billingEnvSchema = envSchema.extend({
  STRIPE_SECRET_KEY: z
    .string({ error: "STRIPE_SECRET_KEY is not set" })
    .regex(/^(sk|rk)_test_/, "STRIPE_SECRET_KEY must be a test key (sk_test_… or rk_test_…)"),
  STRIPE_WEBHOOK_SECRET: z.string({ error: "STRIPE_WEBHOOK_SECRET is not set" }).startsWith("whsec_"),
});

export type BillingEnv = z.infer<typeof billingEnvSchema>;

export function readBillingEnv(source: Record<string, string | undefined> = process.env): BillingEnv {
  return billingEnvSchema.parse(source);
}

/**
 * Which payment provider the app uses (one port, the provider chosen by configuration).
 *   PAYMENTS_PROVIDER  none   payments off (the default, also when unset): the invite-only beta sells nothing
 *                      mock   no money moves: a test checkout page in the app, signed webhooks (@pylab/payments-mock)
 *                      stripe Stripe in test mode (needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET)
 *   PAYMENTS_MOCK_SECRET  signs the mock's checkouts and webhooks; unset, it is derived from BETTER_AUTH_SECRET.
 */
export const paymentsEnvSchema = envSchema.extend({
  PAYMENTS_PROVIDER: z.enum(["mock", "stripe", "none"]).optional(),
  PAYMENTS_MOCK_SECRET: z.string().min(16, "PAYMENTS_MOCK_SECRET must be at least 16 characters").optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
});

export type PaymentsProvider = "mock" | "stripe" | "none";

export function readPaymentsProvider(source: Record<string, string | undefined> = process.env): PaymentsProvider {
  const env = paymentsEnvSchema.parse({ ...source, PAYMENTS_PROVIDER: source.PAYMENTS_PROVIDER?.trim() || undefined });
  return env.PAYMENTS_PROVIDER ?? "none";
}

/**
 * How access is decided (PRD Decisions, 3).
 *   ACCESS_MODE  beta          (the default, also when unset or unknown) every invited account is entitled for free,
 *                              and no price, plan or checkout is shown anywhere
 *                subscription  access follows the stored subscription; for when PyLab opens to the public
 */
export function readAccessMode(source: Record<string, string | undefined> = process.env): "beta" | "subscription" {
  return source.ACCESS_MODE?.trim().toLowerCase() === "subscription" ? "subscription" : "beta";
}

/**
 * The root admins: a comma-separated list of email addresses, compared without case with the verified session's email
 * (sign-in requires a verified address). They get the admin role on sign-in and the app cannot take it from them or
 * suspend them (packages/auth); every other role lives in the database (Better Auth's admin plugin). Empty or unset:
 * only the roles already stored.
 */
export const adminEnvSchema = envSchema.extend({
  /**
   * Who may open a new account. "invite" (the default, also when unset): only the addresses in ADMIN_EMAILS, the ones
   * the admins listed and whoever holds an invite. "open": anyone, as before; for local development and the e2e tests.
   */
  SIGNUP_MODE: z
    .string()
    .optional()
    .transform((raw) => (raw?.trim().toLowerCase() === "open" ? ("open" as const) : ("invite" as const))),
  ADMIN_EMAILS: z
    .string()
    .optional()
    .transform((raw) =>
      (raw ?? "")
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
});

export type AdminEnv = z.infer<typeof adminEnvSchema>;

export function readAdminEnv(source: Record<string, string | undefined> = process.env): AdminEnv {
  return adminEnvSchema.parse(source);
}

/**
 * What the server sandbox needs (@pylab/sandbox), read lazily on the first graded run. On Vercel the SDK authenticates
 * with VERCEL_OIDC_TOKEN; elsewhere VERCEL_TOKEN goes with VERCEL_TEAM_ID and VERCEL_PROJECT_ID (those two alone are ignored: Vercel injects them). `local` runs a local python3 without
 * isolation and is refused in production.
 */
export const sandboxEnvSchema = envSchema
  .extend({
    SANDBOX_PROVIDER: z.enum(["vercel", "local"]).default("vercel"),
    VERCEL_OIDC_TOKEN: z.string().optional(),
    VERCEL_TEAM_ID: z.string().optional(),
    VERCEL_PROJECT_ID: z.string().optional(),
    VERCEL_TOKEN: z.string().optional(),
    /** Per-run limits; @pylab/sandbox still caps them (30 s, 1024 MB). */
    SANDBOX_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(5_000),
    SANDBOX_MEMORY_MB: z.coerce.number().int().min(64).max(1024).default(128),
    /**
     * The e2e server only: `next start` runs as production, where python3 on the machine is refused. "1" lets it run
     * there for the end-to-end tests (X7, hidden tests); never honoured on Vercel (VERCEL=1).
     */
    SANDBOX_LOCAL_E2E: z.enum(["0", "1"]).default("0"),
    VERCEL: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.SANDBOX_PROVIDER === "local" && env.NODE_ENV === "production" && !localSandboxInProduction(env))
      ctx.addIssue({ code: "custom", path: ["SANDBOX_PROVIDER"], message: "local is not isolated: not in production" });
    // Explicit credentials start with VERCEL_TOKEN. The runtime of a Vercel deployment injects VERCEL_PROJECT_ID (and
    // sometimes VERCEL_TEAM_ID) by itself, so those two alone are not credentials: without a token the SDK uses OIDC.
    const explicit = Boolean(env.VERCEL_TOKEN);
    if (explicit && !(env.VERCEL_TEAM_ID && env.VERCEL_PROJECT_ID))
      ctx.addIssue({
        code: "custom",
        path: ["VERCEL_TOKEN"],
        message: "set VERCEL_TEAM_ID, VERCEL_PROJECT_ID and VERCEL_TOKEN together",
      });
    // On Vercel the OIDC token is not an environment variable: the platform passes it to each request in the
    // x-vercel-oidc-token header, and @vercel/oidc reads it from there. So VERCEL_OIDC_TOKEN is only required where the
    // app does not run on Vercel (VERCEL unset), for example `next start` in production mode on another machine.
    if (
      env.SANDBOX_PROVIDER === "vercel" &&
      !explicit &&
      !env.VERCEL_OIDC_TOKEN &&
      env.NODE_ENV === "production" &&
      !env.VERCEL
    )
      ctx.addIssue({
        code: "custom",
        path: ["VERCEL_OIDC_TOKEN"],
        message: "needs VERCEL_OIDC_TOKEN or VERCEL_TEAM_ID/VERCEL_PROJECT_ID/VERCEL_TOKEN",
      });
  });

export type SandboxEnv = z.infer<typeof sandboxEnvSchema>;

/** Whether python3 on the machine may run under a production build: the e2e server only, never on Vercel. */
export function localSandboxInProduction(env: { SANDBOX_LOCAL_E2E?: string; VERCEL?: string }): boolean {
  return env.SANDBOX_LOCAL_E2E === "1" && env.VERCEL !== "1";
}

/**
 * Whether the stand-in P4 and P5 exams of the end-to-end tests may be used (#166, #3, @pylab/curriculum
 * EXAM_FIXTURE_FORMS): the e2e server only (EXAM_FIXTURES_E2E=1), never on Vercel.
 */
export function examFixturesOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.EXAM_FIXTURES_E2E === "1" && env.VERCEL !== "1";
}

export function readSandboxEnv(source: Record<string, string | undefined> = process.env): SandboxEnv {
  return sandboxEnvSchema.parse(source);
}

/**
 * Where the trusted runner (#7) finds Python: the deployment's own Python function on Vercel (`api/trusted_python.py`,
 * signed with a key derived from BETTER_AUTH_SECRET and bound to the deployment), python3 on the machine elsewhere.
 * Read on the first content check.
 */
export const trustedPythonEnvSchema = envSchema
  .extend({
    VERCEL: z.string().optional(),
    BETTER_AUTH_SECRET: z.string().optional(),
    /** Set by Vercel at runtime: the function of another deployment (a preview, an older one) refuses the call. */
    VERCEL_DEPLOYMENT_ID: z.string().optional(),
    /** The app's public URL: production calls the function on its own domain, which Deployment Protection leaves open. */
    BETTER_AUTH_URL: z.url().optional(),
    /** Set by Vercel: the project's production domain, used when BETTER_AUTH_URL is not set. */
    VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
    VERCEL_ENV: z.string().optional(),
    /** Set by Vercel: this deployment's own URL, which a preview calls its function on. */
    VERCEL_URL: z.string().optional(),
    /** Set by Vercel when "Protection Bypass for Automation" is on: lets a preview reach its own protected URL. */
    VERCEL_AUTOMATION_BYPASS_SECRET: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.VERCEL !== "1") return;
    if (!env.BETTER_AUTH_SECRET)
      ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_SECRET"], message: "required on Vercel" });
    if (!env.VERCEL_DEPLOYMENT_ID)
      ctx.addIssue({ code: "custom", path: ["VERCEL_DEPLOYMENT_ID"], message: "required on Vercel" });
    if (!env.BETTER_AUTH_URL && !env.VERCEL_PROJECT_PRODUCTION_URL)
      ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_URL"], message: "needed to reach the Python function" });
  });

export type TrustedPythonEnv = z.infer<typeof trustedPythonEnvSchema>;

export function readTrustedPythonEnv(source: Record<string, string | undefined> = process.env): TrustedPythonEnv {
  return trustedPythonEnvSchema.parse(source);
}

/**
 * The URL of this deployment's trusted Python function, or null off Vercel (python3 on the machine). Production calls
 * it on its domain; a preview on its own deployment URL (behind Deployment Protection: it needs the automation bypass),
 * never on production's, whose function would refuse a preview's signature anyway.
 */
export function trustedPythonUrl(env: TrustedPythonEnv): string | null {
  if (env.VERCEL !== "1") return null;
  const origin =
    env.VERCEL_ENV !== "production" && env.VERCEL_URL
      ? `https://${env.VERCEL_URL}`
      : (env.BETTER_AUTH_URL ?? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  return new URL("/api/trusted_python", origin).toString();
}
