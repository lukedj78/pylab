import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./coverage";
import { freshEmail, type Lang, say, signUpWithInvite } from "./invitee";

/**
 * The profile (issue #195, boards K1 to K3): a new account sees "Your profile" once, before the app and the passkey
 * offer; it saves a display name, a username (unique whatever the letter case) and an avatar from the fixed set, or
 * skips with the name from the address and the initials; Account shows them and "Edit profile" (K3) changes them.
 */
test.use({ storageState: { cookies: [], origins: [] } });

/** A username no other run has used (3 to 20 letters and digits). */
const freshUsername = () => `p${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 3).toString(36)}`;

async function noAxeViolations(page: Page) {
  // The kit's entrance animations fade text in: measured mid-fade, the contrast would be wrong.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
}

const nameField = (page: Page | Locator, lang: Lang) => page.getByLabel(say(lang, "Profile.name.label"));
const usernameField = (page: Page | Locator, lang: Lang) => page.getByLabel(say(lang, "Profile.username.label"));
const avatarOption = (page: Page | Locator, lang: Lang, id: string) =>
  page.getByRole("radio", { name: say(lang, `Profile.avatar.names.${id}`) });

for (const lang of ["en", "it"] as const) {
  test(`K1 in ${lang}: the step, its fields and its accessibility`, async ({ page }) => {
    await signUpWithInvite(page, lang, freshEmail("kay"), { profile: "stay" });
    await expect(page.getByRole("heading", { level: 1, name: say(lang, "Profile.setup.title") })).toBeVisible();
    await expect(page.getByText(say(lang, "Profile.setup.step"))).toBeVisible();
    // The name and the username are suggested from the address; the first avatar, the initials, is chosen.
    await expect(nameField(page, lang)).toHaveValue("Kay");
    await expect(usernameField(page, lang)).toHaveValue(/^kay_/);
    await expect(avatarOption(page, lang, "initials")).toBeChecked();
    await expect(page.getByRole("radio")).toHaveCount(9);
    await noAxeViolations(page);
  });
}

test("a first sign-in: the profile is saved once and shown in the header, the menu and Account", async ({ page }) => {
  const email = freshEmail("profile");
  const username = freshUsername();
  await signUpWithInvite(page, "en", email, { profile: "stay" });

  // The step comes before the passkey offer.
  await expect(page.getByTestId("passkey-prompt")).toHaveCount(0);

  // The rules show as the person types; nothing is saved while a field is wrong.
  await nameField(page, "en").fill("   ");
  await usernameField(page, "en").fill("ab");
  await page.getByRole("button", { name: say("en", "Profile.setup.continue") }).click();
  await expect(page.getByTestId("name-error")).toHaveText(say("en", "Profile.name.invalid"));
  await expect(page.getByTestId("username-error")).toHaveText(say("en", "Profile.username.invalid"));
  await expect(page).toHaveURL(/\/en\/app\/profile$/);

  await nameField(page, "en").fill("  Ada Lovelace  ");
  await usernameField(page, "en").fill(username);
  await avatarOption(page, "en", "brackets").click();
  // The preview changes at once.
  await expect(avatarOption(page, "en", "brackets")).toBeChecked();
  await expect(page.getByTestId("preview-name")).toHaveText("Ada Lovelace");
  await page.getByRole("button", { name: say("en", "Profile.setup.continue") }).click();
  await page.waitForURL(/\/en\/app$/);

  // Today, and now the passkey offer (A5): after the profile step, as the board orders them.
  const offer = page.getByTestId("passkey-prompt");
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: say("en", "Account.prompt.later") }).click();
  await expect(offer).toHaveCount(0);

  // The header's avatar and the menu's name.
  await expect(page.locator('header [data-avatar="brackets"]')).toBeVisible();
  await page.getByRole("button", { name: say("en", "App.account"), exact: true }).click();
  await expect(page.getByRole("menu")).toContainText("Ada Lovelace");
  await page.keyboard.press("Escape");

  // Account (K2).
  await page.goto("/en/app/account");
  await expect(page.getByTestId("account-name")).toHaveText("Ada Lovelace");
  await expect(page.getByTestId("account-username")).toHaveText(`@${username}`);
  await expect(page.getByTestId("account-email")).toContainText(email);

  // Once only: the step does not come back.
  await page.goto("/en/app/profile");
  await page.waitForURL(/\/en\/app$/);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(say("en", "Profile.setup.title"));
});

test("a username is unique whatever the letter case: the second person is told, with two free proposals", async ({
  page,
  browser,
}) => {
  const username = freshUsername();
  await signUpWithInvite(page, "en", freshEmail("first"), { profile: "stay" });
  await usernameField(page, "en").fill(username);
  await page.getByRole("button", { name: say("en", "Profile.setup.continue") }).click();
  await page.waitForURL(/\/en\/app$/);

  const second = await (await browser.newContext()).newPage();
  await signUpWithInvite(second, "en", freshEmail("second"), { profile: "stay" });
  await usernameField(second, "en").fill(username.toUpperCase());
  await second.getByRole("button", { name: say("en", "Profile.setup.continue") }).click();
  const error = second.getByTestId("username-error");
  await expect(error).toContainText(say("en", "Profile.username.taken"));
  await expect(second).toHaveURL(/\/en\/app\/profile$/);
  const proposals = error.getByRole("button");
  await expect(proposals).toHaveCount(2);
  await expect(proposals.first()).toHaveText(`${username}_py`);
  await expect(proposals.last()).toHaveText(`${username}2`);
  await noAxeViolations(second);

  // A proposal fills the field and goes through.
  await proposals.first().click();
  await expect(usernameField(second, "en")).toHaveValue(`${username}_py`);
  await second.getByRole("button", { name: say("en", "Profile.setup.continue") }).click();
  await second.waitForURL(/\/en\/app$/);
  await second.context().close();
});

test("skipping: the name from the address, a username made from it, the initials, and no second showing", async ({
  page,
}) => {
  await signUpWithInvite(page, "en", freshEmail("skipper"), { profile: "stay" });
  await page.getByRole("button", { name: say("en", "Profile.setup.skip") }).click();
  await page.waitForURL(/\/en\/app$/);
  await expect(page.locator('header [data-avatar="initials"]')).toHaveText("S");

  await page.goto("/en/app/account");
  await expect(page.getByTestId("account-name")).toHaveText("Skipper");
  await expect(page.getByTestId("account-username")).toHaveText(/^@skipper_/);
  await page.goto("/en/app/profile");
  await page.waitForURL(/\/en\/app$/);
});

test("Edit profile (K3): cancel keeps what is saved, save changes the three fields", async ({ page }) => {
  await signUpWithInvite(page, "en", freshEmail("editor"));
  await page.goto("/en/app/account");
  await expect(page.getByTestId("account-name")).toHaveText("Editor");

  const edit = page.getByRole("button", { name: say("en", "Profile.edit.open") });
  await edit.click();
  const dialog = page.getByRole("dialog", { name: say("en", "Profile.edit.title") });
  await expect(dialog).toBeVisible();
  await nameField(dialog, "en").fill("Someone else");
  await avatarOption(dialog, "en", "wave").click();
  await dialog.getByRole("button", { name: say("en", "Profile.edit.cancel") }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveText("Editor");
  await expect(page.locator('header [data-avatar="initials"]')).toBeVisible();

  const username = freshUsername();
  await edit.click();
  await expect(dialog).toBeVisible();
  // Reopened from what is saved, not from the abandoned edit.
  await expect(nameField(dialog, "en")).toHaveValue("Editor");
  await noAxeViolations(page);
  await nameField(dialog, "en").fill("Grace Hopper");
  await usernameField(dialog, "en").fill(username);
  await avatarOption(dialog, "en", "dots").click();
  await dialog.getByRole("button", { name: say("en", "Profile.edit.save") }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveText("Grace Hopper");
  await expect(page.getByTestId("account-username")).toHaveText(`@${username}`);
  await expect(page.locator('header [data-avatar="dots"]')).toBeVisible();

  // Kept on the next visit.
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText("Grace Hopper");
  await expect(page.locator('header [data-avatar="dots"]')).toBeVisible();
});
