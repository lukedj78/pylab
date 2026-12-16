import pg from "pg";
import { ADMIN_EMAIL, databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { freshEmail, signUpWithInvite } from "./invitee";
import { signInWithCode } from "./outbox";

/** J1: named so that it runs after the learner tests, when the funnel has someone in it. */
test("the admin reads the Overview, with the same numbers as Measures, and an editor cannot open it", async ({
  page,
  browser,
}) => {
  await signInWithCode(page, ADMIN_EMAIL);
  // /app/admin leads to the Overview, which is in the sidebar.
  await page.goto("/en/app/admin");
  await expect(page).toHaveURL(/\/en\/app\/admin\/overview$/);
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  await expect(page.getByTestId("admin-sidebar").getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByTestId("overview-todo")).toBeVisible();
  await expect(page.getByTestId("overview-empty").or(page.getByTestId("overview-charts"))).toBeVisible();

  if (await page.getByTestId("overview-charts").isVisible()) {
    await expect(page.getByTestId("overview-figures").locator("> *")).toHaveCount(4);
    for (const chart of ["retention", "cost", "items", "exams"]) {
      const card = page.getByTestId(`overview-chart-${chart}`);
      await expect(card.getByRole("heading", { level: 2 })).toBeVisible();
      // A sentence that sums the chart up, besides the bars.
      await expect(card.locator("p").first()).not.toBeEmpty();
    }
    // The same D7 and D30 as the Measures page.
    const overview = {
      d7: await page.getByTestId("overview-d7").locator("p").nth(1).textContent(),
      d30: await page.getByTestId("overview-d30").locator("p").nth(1).textContent(),
    };
    await page.goto("/en/app/admin/metrics");
    await expect(page.getByTestId("metrics-d7").locator("p").nth(1)).toHaveText(overview.d7 ?? "");
    await expect(page.getByTestId("metrics-d30").locator("p").nth(1)).toHaveText(overview.d30 ?? "");
    await page.goBack();
  }

  // The filters keep the page and mark the one chosen.
  await page.getByTestId("overview-range").getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/range=7d/);
  await expect(page.getByTestId("overview-range").getByRole("link", { name: "7 days" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const email = freshEmail("editor-overview");
  const context = await browser.newContext();
  const editor = await context.newPage();
  await signUpWithInvite(editor, "en", email);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query('update "user" set role = $1 where email = $2', ["editor", email]);
  await client.end();
  await editor.goto("/en/app/admin/overview");
  await expect(editor.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  await expect(editor.getByTestId("overview-todo")).toHaveCount(0);
  await context.close();
});
