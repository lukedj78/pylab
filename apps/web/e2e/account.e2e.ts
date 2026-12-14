import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite } from "./invitee";

/**
 * The account page (issue #38, board F1): reached from the avatar's menu, it shows who is signed in, the language and
 * theme switches and the beta access ("Free, everything included"), with no price, plan or checkout anywhere. The theme
 * is applied at once and kept on the next visit; the language switch reloads the page in Italian.
 */
test("the account page: profile, language, theme and free beta access, no payment pages", async ({ page }) => {
  const email = freshEmail("account");
  await signUpWithInvite(page, "en", email);

  await page.getByRole("button", { name: say("en", "App.account"), exact: true }).click();
  await page.getByRole("menuitem", { name: say("en", "App.account") }).click();
  await expect(page).toHaveURL(/\/en\/app\/account$/);
  await expect(page.getByRole("heading", { level: 1, name: say("en", "Account.title") })).toBeVisible();
  await expect(page.getByTestId("account-email")).toContainText(email);
  await expect(page.getByTestId("beta-access")).toContainText(say("en", "Account.beta.title"));
  await expect(page.getByText(say("en", "Account.passkeys.none"))).toBeVisible();

  // Nothing about paying: no such words on the page, no link to a payment page (avatar menu open too), no such route.
  await expect(page.locator("body")).not.toContainText(/\b(price|pricing|checkout|subscription|plans?|billing)\b/i);
  await page.getByRole("button", { name: say("en", "App.account"), exact: true }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(
    page.locator('a[href*="pricing"], a[href*="checkout"], a[href*="billing"], a[href*="subscri"]'),
  ).toHaveCount(0);
  await expect(page.getByRole("menu")).not.toContainText(/\b(price|pricing|checkout|subscription|plans?|billing)\b/i);
  await page.keyboard.press("Escape");
  for (const path of ["/en/pricing", "/en/checkout", "/en/app/billing", "/en/app/subscription", "/it/prezzi"]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(404);
  }

  // Dark, at once and on the next visit; then back to the system's (light in the test browser).
  const theme = page.getByRole("radiogroup", { name: say("en", "Account.profile.theme") });
  await theme.getByRole("radio", { name: say("en", "Account.profile.themes.dark") }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(theme.getByRole("radio", { name: say("en", "Account.profile.themes.dark") })).toBeChecked();
  await theme.getByRole("radio", { name: say("en", "Account.profile.themes.system") }).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

  // Italian: the same page, in Italian.
  await page
    .getByRole("radiogroup", { name: say("en", "Account.profile.language") })
    .getByRole("radio", { name: "Italiano" })
    .click();
  await expect(page).toHaveURL(/\/it\/app\/account$/);
  await expect(page.getByTestId("beta-access")).toContainText(say("it", "Account.beta.title"));
  await expect(page.getByRole("radiogroup", { name: say("it", "Account.profile.language") })).toBeVisible();
});
