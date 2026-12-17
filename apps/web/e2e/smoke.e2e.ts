import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { codesTo, latestCode, signInWithCode } from "./outbox";

test.describe("the scaffold", () => {
  test("serves the beta landing in English and Italian", async ({ page }) => {
    await page.goto("/en");
    await expect(
      page.getByRole("heading", { level: 1, name: "From zero to real Python. Then on to AI." }),
    ).toBeVisible();
    await expect(page.getByText("For now you need an invite to join.")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.goto("/it");
    await expect(page.getByRole("heading", { level: 1, name: "Da zero a Python vero. Poi all'AI." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cinque livelli. E un ramo per l'AI." })).toBeVisible();
    // The levels graph plays its entrance once it is in view: the AI branch leaves P3 and ends at the exam.
    const exam = page.getByRole("heading", { name: "Esame AI con progetto" });
    await exam.scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: "Python per l'AI" })).toBeVisible();
    await expect(exam).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "it");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "pylab");
  });

  test("draws the levels graph on a phone too, top to bottom", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/it");
    const exam = page.getByRole("heading", { name: "Esame AI con progetto" });
    await exam.scrollIntoViewIfNeeded();
    // On a phone the AI track opens with its own card under P3, then its modules follow P4 and P5.
    await expect(page.getByRole("heading", { name: "Python per l'AI" })).toBeVisible();
    await expect(page.getByText("da qui parte il ramo AI")).toBeVisible();
    await expect(exam).toBeVisible();
  });

  test("sends a signed-in visitor of the home straight on to Today", async ({ page }) => {
    await signInWithCode(page, ADMIN_EMAIL);
    // The session cookie is the real one, set by the sign-in: no "Sign in" or "I have an invite" for someone already in.
    expect((await page.context().cookies()).some((cookie) => cookie.name.includes("session"))).toBe(true);
    for (const path of ["/it", "/en", "/"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/(it|en)\/app$/);
      await expect(page.getByRole("link", { name: /^(Accedi|Sign in)$/ })).toHaveCount(0);
    }
  });

  test("answers unknown paths with the localized not-found page", async ({ page }) => {
    const response = await page.goto("/it/nowhere");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Questa pagina non esiste" })).toBeVisible();
    await expect(page.getByText("KeyError: 'questa'")).toBeVisible();
    await expect(page.getByRole("link", { name: "Torna a Oggi" })).toHaveAttribute("href", "/it/app");
    await expect(page.getByRole("link", { name: "Accedi" })).toBeVisible();
  });

  test("answers a path outside any language with the same page, in PyLab's theme", async ({ page }) => {
    const response = await page.goto("/nowhere.html");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "pylab");
    await expect(page.getByRole("link", { name: "Back to Today" })).toBeVisible();
  });

  test("X2: a page that fails shows the error page with a code and a retry", async ({ page }) => {
    await page.goto("/en/e2e-error");
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    await expect(page.getByText("HTTPError: 500 Internal Server Error")).toBeVisible();
    await expect(page.getByText(/^error code \S+/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to Today" })).toHaveAttribute("href", "/en/app");
    // One header only: the group's boundary sits inside the public layout.
    await expect(page.getByRole("link", { name: "PyLab" })).toHaveCount(1);
  });

  test("X3: the maintenance page, in both languages", async ({ page }) => {
    await page.goto("/en/maintenance");
    await expect(page.getByRole("heading", { name: "PyLab is under maintenance" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reload the page" })).toBeVisible();
    await page.goto("/it/maintenance");
    await expect(page.getByRole("heading", { name: "PyLab è in manutenzione" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ricarica la pagina" })).toBeVisible();
  });

  test("does not serve the developer pages to a visitor in production", async ({ page }) => {
    for (const path of ["/en/dev", "/it/dev/showcase", "/it/dev/emails"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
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

    const before = (await codesTo(ADMIN_EMAIL)).length;
    const sent = await request.post("/api/auth/email-otp/send-verification-otp", {
      data: { email: ADMIN_EMAIL, type: "sign-in" },
    });
    expect(sent.ok()).toBe(true);
    const otp = await latestCode(ADMIN_EMAIL, before);
    const signedIn = await request.post("/api/auth/sign-in/email-otp", { data: { email: ADMIN_EMAIL, otp } });
    expect(signedIn.ok()).toBe(true);

    const session = await request.get("/api/auth/get-session");
    expect(await session.json()).toMatchObject({ user: { email: ADMIN_EMAIL, role: "admin" } });
  });
});
