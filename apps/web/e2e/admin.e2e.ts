import pg from "pg";
import { ADMIN_EMAIL, databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { freshEmail, signUpWithInvite } from "./invitee";
import { signInWithCode } from "./outbox";

/** The admin pages beyond the first sign-in: managing a person, and an invite sent to an address. */
test.describe
  .serial("the admin manages people and invites", () => {
    const person = freshEmail("managed");
    const invited = freshEmail("invited");

    test("the admin suspends, reactivates, promotes and signs out a person", async ({ page, browser }) => {
      const learner = await (await browser.newContext()).newPage();
      await signUpWithInvite(learner, "en", person);

      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/admin/users");
      const row = page.getByTestId("admin-user-row").filter({ hasText: person });
      const open = async (action: string) => {
        await row.getByRole("button", { name: `Actions for ${person}` }).click();
        await page.getByRole("menuitem", { name: action }).click();
      };

      await open("Suspend");
      await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
      await expect(row).toContainText("suspended");

      await open("Reactivate");
      await page.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
      await expect(row).not.toContainText("suspended");

      await open("Change role");
      await page.getByRole("dialog").getByRole("combobox").selectOption("editor");
      await page.getByRole("dialog").getByRole("button", { name: "Change role" }).click();
      await expect(row).toContainText("editor");

      // An editor cannot be suspended: the server says so and the dialog stays.
      await open("Suspend");
      await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
      await expect(page.getByText("An admin or an editor cannot be suspended: change the role first.")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();

      await open("Sign out everywhere");
      await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await learner.goto("/en/app");
      await expect(learner).toHaveURL(/\/en\/sign-in/);
    });

    test("the admin invites an address, then revokes the invite", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/admin/invites");
      await page.getByLabel("Email").fill("not-an-email");
      await page.getByRole("button", { name: "Create invite" }).click();
      await expect(page.getByText("This does not look like an email address.")).toBeVisible();
      await expect(page.getByTestId("invite-link")).toBeHidden();

      await page.getByLabel("Email").fill(invited);
      await page.getByRole("button", { name: "Create invite" }).click();
      await expect(page.getByTestId("invite-link")).toBeVisible();
      await expect(page.getByText(/Invite also sent by email|The email was not sent/)).toBeVisible();

      await page.reload();
      const row = page.getByTestId("invite-row").filter({ hasText: invited });
      await expect(row).toContainText("pending");
      // Copy link on a pending invite hands the admin the same link the invitee gets.
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await row.getByTestId("invite-copy").click();
      await expect(row.getByTestId("invite-copy")).toHaveText("Copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/en\/invite\/[A-Za-z0-9-]+$/);
      await row.getByRole("button", { name: "Revoke" }).click();
      await expect(row).toContainText("revoked");
      await expect(row.getByTestId("invite-copy")).toHaveCount(0);
    });
  });

test("the admin reads the AI spend page, in both languages", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/spend");
  await expect(page.getByRole("heading", { name: "AI spend", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "AI spend" })).toHaveAttribute("aria-current", "page");
  // Either the empty month or the page's three figures, the chart and the table by function.
  await expect(page.getByTestId("spend-empty").or(page.getByTestId("spend-month"))).toBeVisible();
  if (await page.getByTestId("spend-month").isVisible()) {
    await expect(page.getByTestId("spend-today")).toBeVisible();
    await expect(page.getByTestId("spend-per-user")).toBeVisible();
    await expect(page.getByTestId("spend-days").getByRole("progressbar")).toHaveCount(7);
    await expect(page.getByTestId("spend-functions")).toBeVisible();
  }

  await page.goto("/it/app/admin/spend");
  await expect(page.getByRole("heading", { name: "Spesa AI", level: 1 })).toBeVisible();
});

test.describe("the item bank and the test console", () => {
  async function makeStaff(browser: import("@playwright/test").Browser, role: "author" | "editor") {
    const email = freshEmail(role);
    const context = await browser.newContext();
    const page = await context.newPage();
    await signUpWithInvite(page, "en", email);
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    await client.query('update "user" set role = $1 where email = $2', [role, email]);
    await client.end();
    return page;
  }

  test("an author runs the reference solution of an item and sees every test green", async ({ browser }) => {
    const page = await makeStaff(browser, "author");
    await page.goto("/en/app/admin/items");
    await expect(page.getByRole("heading", { name: /^Exercises · \d+$/, level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Exercises", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByRole("searchbox").fill("ex-p1-01");
    await page.keyboard.press("Enter");
    await page.getByTestId("admin-item-row").first().getByRole("link").click();
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByText("All tests passed")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Run again" })).toBeVisible();

    await page.goto("/en/app/admin/items?q=zzz-no-such-item");
    await expect(page.getByTestId("items-empty")).toBeVisible();
  });

  test("an editor reads the list but cannot run anything, and sees no other admin page", async ({ browser }) => {
    const page = await makeStaff(browser, "editor");
    await page.goto("/en/app/admin/items");
    await expect(page.getByTestId("admin-item-row").first()).toBeVisible();
    await expect(page.getByTestId("admin-items").getByRole("link")).toHaveCount(0);
    await expect(page.getByTestId("test-console")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
    await page.goto("/en/app/admin/spend");
    await expect(page.getByRole("heading", { name: "AI spend" })).toHaveCount(0);
  });
});

test("the admin sets the AI cost target per active user, and an invalid value shows an error", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/spend");
  const field = page.getByLabel("Target per active user, in dollars per month");
  await expect(field).toBeVisible();
  await field.fill("0");
  await page.getByTestId("spend-threshold-form").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter an amount above 0 and up to 1000 dollars.")).toBeVisible();
  await field.fill("2,5");
  await page.getByTestId("spend-threshold-form").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Target saved.")).toBeVisible();
  await page.reload();
  await expect(field).toHaveValue("2.5");

  await page.goto("/it/app/admin/spend");
  await expect(page.getByLabel("Soglia per utente attivo, in dollari al mese")).toBeVisible();
});

test("the admin sets the AI project cap per attempt, out-of-range values are refused, and the function shows at zero", async ({
  page,
}) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/spend");
  await expect(page.getByTestId("spend-ai-project")).toContainText("AI project (Python for AI) this month: 0 calls");
  const field = page.getByLabel("Cap per student per attempt, in euros");
  await expect(field).toBeVisible();
  const save = page.getByTestId("spend-project-cap-form").getByRole("button", { name: "Save" });
  for (const bad of ["0.05", "10.01", "abc"]) {
    await field.fill(bad);
    await save.click();
    await expect(save).toBeEnabled();
    // The field's own error (the kit's announcer repeats it in a live region for a moment).
    await expect(
      page
        .getByTestId("spend-project-cap-form")
        .getByText("Enter an amount from 0.10 to 10.00 euros, with at most two decimals."),
    ).toBeVisible();
  }
  await field.fill("2,5");
  await save.click();
  await expect(page.getByText("Cap saved.")).toBeVisible();
  await page.reload();
  await expect(field).toHaveValue("2.5");
  await expect(page.getByTestId("spend-ai-project")).toContainText("€2.50");

  await page.goto("/it/app/admin/spend");
  await expect(page.getByLabel("Tetto per studente e per tentativo, in euro")).toBeVisible();
  await expect(page.getByTestId("spend-ai-project")).toContainText(
    "Progetto AI (Python per l'AI) questo mese: 0 chiamate",
  );
});

test("an editor sees no AI cost target field and cannot open the AI spend page", async ({ browser }) => {
  const email = freshEmail("editor-spend");
  const context = await browser.newContext();
  const page = await context.newPage();
  await signUpWithInvite(page, "en", email);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query('update "user" set role = $1 where email = $2', ["editor", email]);
  await client.end();
  // The page streams behind its loading skeleton, so the status line is already sent: the access-denied page (X5) is the check.
  await page.goto("/en/app/admin/spend");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  await expect(page.getByTestId("spend-threshold")).toHaveCount(0);
  await expect(page.getByTestId("spend-ai-project")).toHaveCount(0);
  await context.close();
});

test("the admin reads the Measures page, in both languages", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/metrics");
  await expect(page.getByRole("heading", { name: "Measures", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Measures" })).toHaveAttribute("aria-current", "page");
  // Either the empty state, or the four figures, the funnel with a row for the current month and the exams card.
  await expect(page.getByTestId("metrics-empty").or(page.getByTestId("metrics-funnel"))).toBeVisible();
  if (await page.getByTestId("metrics-funnel").isVisible()) {
    await expect(page.getByTestId("metrics-first-session")).toBeVisible();
    await expect(page.getByTestId("metrics-d7")).toContainText("D7");
    await expect(page.getByTestId("metrics-d30")).toContainText("D30");
    await expect(page.getByTestId("metrics-cohort-row").first()).toBeVisible();
    await expect(page.getByTestId("metrics-exams")).toBeVisible();
    // Counts only: no email address anywhere on the page.
    await expect(page.getByTestId("metrics-funnel")).not.toContainText("@");
  }

  await page.goto("/it/app/admin/metrics");
  await expect(page.getByRole("heading", { name: "Misure", level: 1 })).toBeVisible();
});

test("an editor cannot open the Measures page", async ({ browser }) => {
  const email = freshEmail("editor-metrics");
  const context = await browser.newContext();
  const page = await context.newPage();
  await signUpWithInvite(page, "en", email);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query('update "user" set role = $1 where email = $2', ["editor", email]);
  await client.end();
  await page.goto("/en/app/admin/metrics");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Measures" })).toHaveCount(0);
  await expect(page.getByTestId("metrics-funnel")).toHaveCount(0);
  await context.close();
});

test("the admin opens the developer showcase from the admin header; a learner gets a 404", async ({
  page,
  browser,
}) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin");
  await page.getByRole("link", { name: "Dev tools" }).click();
  await expect(page).toHaveURL(/\/en\/dev$/);
  await expect(page.getByRole("heading", { name: "Strumenti dev" })).toBeVisible();
  const showcase = await page.goto("/en/dev/showcase");
  expect(showcase?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Showcase", level: 1 })).toBeVisible();
  expect((await page.goto("/en/dev/emails"))?.status()).toBe(200);

  const learner = await (await browser.newContext()).newPage();
  await signUpWithInvite(learner, "en", freshEmail("dev-learner"));
  for (const path of ["/en/dev", "/en/dev/showcase", "/en/dev/emails"]) {
    expect((await learner.goto(path))?.status(), path).toBe(404);
  }
});
