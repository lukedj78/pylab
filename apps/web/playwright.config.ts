import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests in a real browser against the production build (`pnpm build` first), on a throwaway Postgres
 * (packages/db/scripts/e2e-server.ts) and with no outside service: no model provider, no email provider (emails are
 * printed and written to the outbox file), payments off.
 *   pnpm --filter @pylab/web e2e
 */
const port = Number(process.env.E2E_PORT ?? 3100);
const dbPort = Number(process.env.E2E_DB_PORT ?? 54329);
export const modelPort = Number(process.env.E2E_MODEL_PORT ?? 4798);
// localhost, not 127.0.0.1: a passkey's relying party is a domain, never an IP address (WebAuthn).
export const baseURL = `http://localhost:${port}`;
/** Each email the app would send, one JSON line (lib/email.ts): the tests read the sign-in code here. */
export const emailOutbox = join(tmpdir(), `pylab-e2e-outbox-${port}.jsonl`);
export const databaseUrl = `postgres://postgres@127.0.0.1:${dbPort}/postgres`;
/** The root admin (ADMIN_EMAILS) of the e2e server. */
export const ADMIN_EMAIL = "admin@e2e.test";
/** E2E_COVERAGE=1 (pnpm e2e:coverage): Node writes the server's V8 coverage here, the browser's goes to coverage/e2e-client. */
const serverCoverageDir = join(process.cwd(), "coverage", "e2e-server");
const coverage = process.env.E2E_COVERAGE === "1";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "en-GB",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // "Later" on the passkey offer (board A5, lib/passkey-device.ts): the tests sign up by code and would otherwise
    // land on Today under that dialog. passkey.e2e.ts starts without it.
    storageState: {
      cookies: [
        {
          name: "pylab-passkey-later",
          value: "1",
          domain: "localhost",
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: ["**/learner.e2e.ts", "**/placement.e2e.ts", "**/admin-phone.e2e.ts"],
    },
    // The lesson flow on a phone (390 px, touch) and in Italian (#54). Chromium with an iPhone's screen: WebKit is not
    // installed on CI.
    {
      name: "phone",
      use: { ...devices["iPhone 14"], browserName: "chromium", defaultBrowserType: "chromium" },
      // The account page (F1), the passkeys (A5, F1) and the profile (K1 to K3) on a phone too.
      testMatch: [
        "**/learner.e2e.ts",
        "**/placement.e2e.ts",
        "**/account.e2e.ts",
        "**/passkey.e2e.ts",
        "**/profile.e2e.ts",
        "**/admin-phone.e2e.ts",
        "**/tab-bar.e2e.ts",
      ],
    },
    {
      name: "italian",
      use: { ...devices["Desktop Chrome"], locale: "it-IT" },
      testMatch: ["**/learner.e2e.ts", "**/placement.e2e.ts"],
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @pylab/db db:e2e-server",
      port: dbPort,
      env: {
        E2E_DB_PORT: String(dbPort),
        // The curriculum lives in the database: the e2e one holds the fake curriculum, which the tests solve.
        E2E_CONTENT_SEED: fileURLToPath(
          new URL("../../packages/services/scripts/seed-fake-content.ts", import.meta.url),
        ),
      },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "node e2e/mock-model.mjs",
      port: modelPort,
      env: { E2E_MODEL_PORT: String(modelPort) },
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: `pnpm start --port ${port} --hostname 127.0.0.1`,
      url: `http://127.0.0.1:${port}/en`,
      // Node writes its coverage when the server exits: stop it with SIGTERM and wait for the file.
      gracefulShutdown: { signal: "SIGTERM", timeout: 20_000 },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        // Not "production": emails are then printed instead of sent through Resend (lib/email.ts). The build is the
        // production build all the same.
        NODE_ENV: "test",
        ...(coverage ? { NODE_V8_COVERAGE: serverCoverageDir } : {}),
        DATABASE_URL: databaseUrl,
        BETTER_AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else-0000",
        BETTER_AUTH_URL: baseURL,
        EMAIL_OUTBOX_FILE: emailOutbox,
        NEXT_PUBLIC_APP_URL: baseURL,
        // The eve agent is not started: these tests never call it, and they need no model. An origin here keeps
        // withEve() from looking for the agent's own production build (.output/).
        EVE_NEXT_PRODUCTION_ORIGIN: "http://127.0.0.1:9",
        ADMIN_EMAILS: ADMIN_EMAIL,
        // Invite-only, as in production: the tests prove that a stranger cannot open an account.
        SIGNUP_MODE: "invite",
        // The server checks of exercises with hidden tests run python3 on this machine (never in production).
        SANDBOX_PROVIDER: "local",
        // `next start` is a production server: this lets it use the local python3 all the same (never on Vercel).
        SANDBOX_LOCAL_E2E: "1",
        // The stand-in P4 exam (packages/curriculum exam/fixture.ts) that tests the final project (#166) until the real
        // P4 exam is written: served only here (never on Vercel).
        EXAM_FIXTURES_E2E: "1",
        PAYMENTS_PROVIDER: "none",
        ANALYTICS_PROVIDER: "none",
        CRON_SECRET: "e2e-only-cron-secret",
        // Opens /e2e-error, a page that throws, so the server-error page (X2) can be tested (app/[locale]/(public)/e2e-error).
        E2E_ERROR_ROUTE: "1",
        DATA_RETENTION_DAYS: "180",
        // The tutor's model is the mock endpoint (e2e/mock-model.mjs): no provider, no key.
        AI_PROVIDER: "",
        ANTHROPIC_API_KEY: "",
        AI_GATEWAY_API_KEY: "",
        AI_PROVIDERS_ALLOWED: "openai-compatible",
        AI_OPENAI_COMPATIBLE_BASE_URL: `http://127.0.0.1:${modelPort}/v1`,
        AI_OPENAI_COMPATIBLE_API_KEY: "e2e-not-a-key",
        AI_MODEL_DEFAULT: "openai-compatible:mock-model",
        AI_CONTEXT_WINDOW_DEFAULT: "128000",
      },
    },
  ],
});
