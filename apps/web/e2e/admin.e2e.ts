import pg from "pg";
import { ADMIN_EMAIL, databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { axe } from "./exam-steps";
import { freshEmail, signUpWithInvite } from "./invitee";
import { signInWithCode } from "./outbox";

/** The admin pages beyond the first sign-in: managing a person, and an invite sent to an address. */
test.describe
  .serial("the admin manages people and invites", () => {
    const person = freshEmail("managed");
    const invited = freshEmail("invited");

    test("the admin filters the list, then changes a person's role and state on their page (J4, J5)", async ({
      page,
      browser,
    }) => {
      const learner = await (await browser.newContext()).newPage();
      await signUpWithInvite(learner, "en", person);

      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/admin/users");
      const row = page.getByTestId("admin-user-row").filter({ hasText: person });
      await expect(row).toContainText("active");
      // Filters: the person is not an admin; the admin is.
      await page.getByRole("link", { name: "Admins", exact: true }).click();
      await expect(page).toHaveURL(/filter=admin/);
      await expect(page.getByTestId("admin-user-row").filter({ hasText: ADMIN_EMAIL })).toBeVisible();
      await expect(row).toHaveCount(0);
      await page.getByRole("link", { name: "All", exact: true }).click();
      await expect(page).toHaveURL(/\/en\/app\/admin\/users$/);
      await page.getByRole("searchbox").fill(person);
      await page.getByRole("searchbox").press("Enter");
      await expect(page.getByTestId("admin-user-row")).toHaveCount(1);
      await expect(page.getByTestId("admin-invite-user")).toHaveAttribute("href", "/en/app/admin/invites");

      // J5: the person's page, with no way to change one's own account.
      await row.getByRole("link").click();
      await expect(page.getByTestId("admin-user-page")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "You are here" })).toContainText("Users");
      await expect(page.getByTestId("admin-user-sessions")).toHaveText("1");
      await axe(page);
      const form = page.getByTestId("admin-user-form");
      const save = form.getByRole("button", { name: "Save changes" });

      // Suspend: the person is out at once, and their data stays.
      await form.getByRole("switch").click();
      await save.click();
      await expect(page.getByTestId("admin-user-status")).toHaveText("suspended");
      await expect(page.getByTestId("admin-user-sessions")).toHaveText("0");
      await learner.goto("/en/app");
      await expect(learner).toHaveURL(/\/en\/sign-in/);

      // Reactivate and make them an admin in one save; an admin cannot then be suspended.
      await form.getByRole("switch").click();
      await form.getByTestId("admin-role-admin").click();
      await save.click();
      await expect(page.getByTestId("admin-user-status")).toHaveText("active");
      await expect(form.getByText("Changes saved.")).toBeVisible();
      await form.getByRole("switch").click();
      await expect(form.getByTestId("admin-user-staff-note")).toBeVisible();
      await expect(save).toBeDisabled();
      await form.getByRole("button", { name: "Cancel" }).click();
      await expect(form.getByRole("switch")).toBeChecked();

      // Back to a user, and "End all" closes the sessions they open again.
      await form.getByTestId("admin-role-user").click();
      await save.click();
      await expect(form.getByText("Changes saved.")).toBeVisible();
      await signInWithCode(learner, person);
      await page.reload();
      await page.getByTestId("admin-user-end-sessions").click();
      await page.getByRole("dialog").getByRole("button", { name: "End all" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(page.getByTestId("admin-user-sessions")).toHaveText("0");
      await learner.goto("/en/app");
      await expect(learner).toHaveURL(/\/en\/sign-in/);

      // Each change is recorded with who did it and the state before and after.
      const db = new pg.Client({ connectionString: databaseUrl });
      await db.connect();
      try {
        const { rows } = await db.query<{ action: string; detail: Record<string, unknown> }>(
          `select a.action, a.detail from admin_audit a join "user" u on u.id = a.target_user_id
           where u.email = $1 order by a.at`,
          [person],
        );
        // Reactivate and promote in one save: the reactivation first (a suspended account cannot become staff).
        expect(rows.map((r) => r.action)).toEqual(["ban", "unban", "set-role", "set-role", "revoke-sessions"]);
        expect(rows[0]?.detail).toMatchObject({ from: "active", to: "suspended" });
        expect(rows[1]?.detail).toMatchObject({ from: "suspended", to: "active" });
        expect(rows[2]?.detail).toMatchObject({ from: "user", to: "admin" });
      } finally {
        await db.end();
      }

      // My own page: nothing to change.
      await page.goto("/en/app/admin/users?filter=admin");
      await page.getByTestId("admin-user-row").filter({ hasText: ADMIN_EMAIL }).getByRole("link").click();
      await expect(page.getByTestId("admin-user-locked")).toBeVisible();
      await expect(page.getByTestId("admin-user-form").getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    test("on a phone the list is cards and the user page fits (J4, J5)", async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
      const page = await context.newPage();
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/admin/users");
      await expect(page.getByTestId("admin-users")).toBeHidden();
      const card = page.getByTestId("admin-user-card").filter({ hasText: person });
      await expect(card).toBeVisible();
      await axe(page);
      await card.getByRole("link").click();
      await expect(page.getByTestId("admin-user-form")).toBeVisible();
      await axe(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await context.close();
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
  // The month's count of server sandboxes against the plan's allowance (5,000), whatever the AI spend is.
  await expect(page.getByTestId("sandbox-usage")).toContainText("of 5,000");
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
  await expect(page.getByTestId("sandbox-usage")).toContainText(/su 5\.?000/);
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
    // Filters: a level narrows the list, "Tests failed" empties it while no check has failed.
    await page.getByRole("combobox", { name: "Status" }).selectOption("1");
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page.getByTestId("items-empty")).toBeVisible();
    await page.getByRole("combobox", { name: "Status" }).selectOption("");
    await page.getByRole("combobox", { name: "Level" }).selectOption("P1");
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByTestId("admin-item-row").first().getByRole("link").click();
    // The card shows the reference solution beside the list.
    await expect(page.getByTestId("reference-solution")).toBeVisible();
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByText("All tests passed")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Run again" })).toBeVisible();

    // #7: the content checks on the published release, on our own server.
    await page.getByRole("button", { name: "Check everything" }).click();
    await expect(page.getByTestId("content-check-ok")).toContainText(/All good in release \d+/, { timeout: 45_000 });
    await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
    // The outcome is kept, for the Overview: a full, manual run, ok, with no problem and no code.
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    const { rows } = await client.query(
      "select scope, source, ok, problems from content_check_runs order by ran_at desc limit 1",
    );
    await client.end();
    expect(rows[0]).toMatchObject({ scope: "full", source: "manual", ok: true, problems: [] });

    await page.goto("/en/app/admin/items?q=zzz-no-such-item");
    await expect(page.getByTestId("items-empty")).toBeVisible();
  });

  test("an author opens a draft of a published item, checks it in the sandbox and publishes it (#8)", async ({
    browser,
  }) => {
    const page = await makeStaff(browser, "author");
    await page.goto("/en/app/admin/items");
    await page.getByTestId("new-draft").click();
    await expect(page.getByRole("heading", { name: "Draft", level: 1 })).toBeVisible();
    await page.getByPlaceholder("An id, e.g. ex-p1-07").fill("ex-p1-02");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    const editor = page.getByTestId("draft-editor");
    await expect(editor.getByLabel("Id", { exact: true })).toHaveValue("ex-p1-02");
    // Started from the published version: its secret part (the solution) is there to change. Saved as it is, so other
    // tests running on the same release see no difference.
    await expect(editor.getByLabel("Secret part")).toHaveValue(/"solution"/);
    await axe(page);
    await editor.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByTestId("draft-saved")).toContainText(/Draft ex-p1-02 v\d+ saved/);
    const row = page.getByTestId("draft-row").filter({ hasText: "ex-p1-02" });
    await expect(row.getByTestId("draft-state")).toHaveText("not checked");
    await expect(row.getByTestId("draft-publish")).toHaveCount(0);
    await row.getByRole("button", { name: /^Check: ex-p1-02/ }).click();
    await expect(row.getByTestId("draft-state")).toHaveText("all green", { timeout: 60_000 });
    await axe(page);
    await row.getByTestId("draft-publish").click();
    await expect(page.getByTestId("draft-row").filter({ hasText: "ex-p1-02" })).toHaveCount(0, { timeout: 30_000 });

    // A JSON part that does not parse, and a draft that breaks the schema, are refused with the reason.
    await page.goto("/en/app/admin/items/draft?id=ex-p1-02");
    await page.getByTestId("draft-editor").getByLabel("Public part").fill("{ nope");
    await page.getByTestId("draft-editor").getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByTestId("editor-problems")).toContainText("The public part is not valid JSON.");
    await page.getByTestId("draft-editor").getByLabel("Public part").fill('{ "id": "ex-p1-02" }');
    await page.getByTestId("draft-editor").getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByTestId("editor-problems")).toContainText("nothing was saved");
  });

  test("an admin makes an author key; the API writes and checks drafts with it, never reads an exam, and stops when it is revoked (#8)", async ({
    page,
    request,
  }) => {
    await signInWithCode(page, ADMIN_EMAIL);
    await page.goto("/en/app/admin/items");
    const keys = page.getByTestId("author-keys");
    await keys.getByLabel("Name").fill("Claude e2e");
    await keys.getByRole("button", { name: "Create key" }).click();
    const token = (await keys.getByTestId("author-key-token").locator("code").textContent()) ?? "";
    expect(token).toMatch(/^pylab_ak_/);
    const auth = { Authorization: `Bearer ${token}` };

    // The published practice item, with its secret part; a published exam item stays out of reach.
    const entry = await request.get("/api/author/entries/ex-p1-01", { headers: auth });
    expect(entry.status()).toBe(200);
    const { published } = await entry.json();
    expect(published.secret).toHaveProperty("solution");
    const exam = await request.get("/api/author/entries/ex-p1-201", { headers: auth });
    expect(exam.status()).toBe(404);

    const bad = await request.post("/api/author/drafts", {
      headers: auth,
      data: { ...published, public: { id: "x" } },
    });
    expect(bad.status()).toBe(422);
    expect((await bad.json()).problems.length).toBeGreaterThan(0);
    const saved = await request.post("/api/author/drafts", { headers: auth, data: published });
    expect(saved.status()).toBe(201);
    const draft = await saved.json();
    expect(draft).toMatchObject({ id: "ex-p1-01" });
    // A practice item whose checks are all green goes out at once.
    const checked = await request.post("/api/author/drafts/check", {
      headers: auth,
      data: { entries: [draft] },
      timeout: 90_000,
    });
    expect(checked.status()).toBe(200);
    expect(await checked.json()).toMatchObject({ ok: true, problems: [], published: expect.any(Number) });

    await page.reload();
    const key = page.getByTestId("author-key").filter({ hasText: "Claude e2e" });
    await key.getByRole("button", { name: "Revoke: Claude e2e" }).click();
    await expect(key.getByText("Revoked")).toBeVisible();
    expect((await request.get("/api/author/drafts", { headers: auth })).status()).toBe(401);
    expect((await request.get("/api/author/drafts")).status()).toBe(401);
  });

  test("an editor reads the list but cannot run anything, and sees no other admin page", async ({ browser }) => {
    const page = await makeStaff(browser, "editor");
    await page.goto("/en/app/admin/items");
    await expect(page.getByTestId("admin-item-row").first()).toBeVisible();
    await expect(page.getByTestId("admin-items").getByRole("link")).toHaveCount(0);
    await expect(page.getByTestId("test-console")).toHaveCount(0);
    await expect(page.getByTestId("reference-solution")).toHaveCount(0);
    await expect(page.getByTestId("content-check")).toHaveCount(0);
    // #8: the drafts are listed for an editor, with no way to write, check or publish one, and no author keys.
    await expect(page.getByTestId("drafts")).toBeVisible();
    await expect(page.getByTestId("new-draft")).toHaveCount(0);
    await expect(page.getByTestId("author-keys")).toHaveCount(0);
    await page.goto("/en/app/admin/items/draft");
    await expect(page.getByRole("heading", { name: "Draft", level: 1 })).toHaveCount(0);
    await page.goto("/en/app/admin/items");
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
