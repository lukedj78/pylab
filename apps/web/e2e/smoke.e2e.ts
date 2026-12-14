import { readFile } from "node:fs/promises";
import { ADMIN_EMAIL, emailOutbox } from "../playwright.config";
import { expect, test } from "./coverage";

/** The code in the latest email to this address (the app writes each email to the outbox file in these tests). */
async function latestCode(email: string): Promise<string> {
  let code = "";
  await expect
    .poll(async () => {
      const lines = (await readFile(emailOutbox, "utf8").catch(() => "")).trim().split("\n").filter(Boolean);
      const last = lines
        .map((l) => JSON.parse(l) as { to: string; text: string })
        .filter((m) => m.to === email)
        .at(-1);
      code = last?.text.match(/^(\d{6})$/m)?.[1] ?? "";
      return code;
    })
    .toMatch(/^\d{6}$/);
  return code;
}

test.describe("the scaffold", () => {
  test("serves the placeholder home in English and Italian", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { name: "PyLab" })).toBeVisible();
    await expect(page.getByText("Python, one step at a time.")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.goto("/it");
    await expect(page.getByText("Python, un passo alla volta.")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "it");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "pylab");
  });

  test("answers unknown paths with the localized not-found page", async ({ page }) => {
    const response = await page.goto("/it/nowhere");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Pagina non trovata" })).toBeVisible();
  });

  test("does not serve the design-system showcase in production", async ({ page }) => {
    const response = await page.goto("/en/dev");
    expect(response?.status()).toBe(404);
  });

  test("sends a signed-out visitor from the signed-in area to sign-in", async ({ page }) => {
    const response = await page.request.get("/it/app", { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(/\/it\/sign-in\?next=%2Fit%2Fapp$/);
  });

  test("reports the database as up", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, db: "ok" });
  });

  test("runs the daily job only with the cron secret", async ({ request }) => {
    expect((await request.get("/api/cron/daily")).status()).toBe(401);
    const ok = await request.get("/api/cron/daily", { headers: { authorization: "Bearer e2e-only-cron-secret" } });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toEqual({ retention: { days: 180, code: 0 } });
  });
});

test.describe("invite-only sign-in", () => {
  test("refuses a code to a stranger, and lets a root admin in with the emailed code", async ({ request }) => {
    const stranger = await request.post("/api/auth/email-otp/send-verification-otp", {
      data: { email: "stranger@e2e.test", type: "sign-in" },
    });
    expect(stranger.ok()).toBe(false);

    const sent = await request.post("/api/auth/email-otp/send-verification-otp", {
      data: { email: ADMIN_EMAIL, type: "sign-in" },
    });
    expect(sent.ok()).toBe(true);
    const otp = await latestCode(ADMIN_EMAIL);
    const signedIn = await request.post("/api/auth/sign-in/email-otp", { data: { email: ADMIN_EMAIL, otp } });
    expect(signedIn.ok()).toBe(true);

    const session = await request.get("/api/auth/get-session");
    expect(await session.json()).toMatchObject({ user: { email: ADMIN_EMAIL, role: "admin" } });
  });
});
