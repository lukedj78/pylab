import { readFile } from "node:fs/promises";
import pg from "pg";
import { databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite } from "./invitee";

/** How many rows of the person's are left: the account, its passkeys, sessions and profile. */
async function rowsOf(email: string) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ id: string }>('select id from "user" where email = $1', [email]);
    const id = rows[0]?.id ?? "";
    const count = async (table: string) =>
      Number((await client.query(`select count(*) as n from "${table}" where user_id = $1`, [id])).rows[0]?.n ?? 0);
    return { user: rows.length, sessions: await count("session"), profiles: await count("user_profiles") };
  } finally {
    await client.end();
  }
}

/**
 * The person's data (issue #37, boards F1 "Your data" and F2): the export downloads one JSON file with the account,
 * the progress and the placement estimates; the deletion starts only once the word is typed, shows its success state,
 * and leaves nothing: the account, its sessions and its profile are gone and the person is signed out.
 */
test("export the data as JSON, then delete the account with the typed word", async ({ page, request }) => {
  const email = freshEmail("data");
  await signUpWithInvite(page, "en", email);
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  await page.goto("/en/app/account");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: say("en", "Account.data.export") }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^pylab-data-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(await readFile((await file.path()) ?? "", "utf8"));
  expect(data.account.email).toBe(email);
  expect(data.data.user_profiles).toHaveLength(1);
  expect(Array.isArray(data.data.code_submissions)).toBe(true);
  expect(Array.isArray(data.placementEstimates)).toBe(true);
  await expect(page.getByText(say("en", "Account.data.exported"))).toBeVisible();

  // Without a session (another client, no cookie) the route gives nothing.
  expect((await request.get("/api/account/export")).status()).toBe(401);

  // F2: the button stays off until the word is typed.
  await page.getByRole("button", { name: say("en", "Account.data.delete") }).click();
  const dialog = page.getByTestId("delete-dialog");
  await expect(dialog).toContainText(say("en", "Account.data.deleteTitle"));
  const confirm = dialog.getByRole("button", { name: say("en", "Account.data.deleteConfirm") });
  await expect(confirm).toBeDisabled();
  const field = dialog.getByLabel("Type DELETE to confirm");
  await field.fill("DELET");
  await expect(confirm).toBeDisabled();
  expect((await rowsOf(email)).user).toBe(1);
  await field.fill("delete");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(dialog).toContainText(say("en", "Account.data.deletedTitle"));
  expect(await rowsOf(email)).toEqual({ user: 0, sessions: 0, profiles: 0 });

  await dialog.getByRole("button", { name: say("en", "Account.data.deletedHome") }).click();
  await page.waitForURL(/\/en$/);
  const cookies = await page.context().cookies();
  expect(cookies.filter((cookie) => cookie.name.includes("better-auth.session"))).toEqual([]);
  await page.goto("/en/app");
  await expect(page).toHaveURL(/\/en\/sign-in/);
});
