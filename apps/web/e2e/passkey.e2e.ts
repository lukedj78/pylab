import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite } from "./invitee";

/**
 * Passkeys (issue #13, boards A5 and F1) on Chromium's virtual authenticator (WebAuthn over CDP: a platform key with
 * the user verified). After signing up by code the offer appears; "Later" keeps it away for the week; then the passkey
 * is made from the offer, a second one from the account page, the person signs in with one, and removes both.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test("make a passkey from the offer and the account page, sign in with it, remove them", async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const options = {
    protocol: "ctap2" as const,
    transport: "internal" as const,
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true,
  };
  const { authenticatorId: first } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options });

  const email = freshEmail("passkey");
  await signUpWithInvite(page, "en", email);

  // A5 after the first sign-in; "Later" keeps it away on this device.
  const offer = page.getByTestId("passkey-prompt");
  await expect(offer).toBeVisible();
  await expect(offer).toContainText(say("en", "Account.prompt.title"));
  // The kit's entrance animations fade text in: measured mid-fade, the contrast would be wrong.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await offer.getByRole("button", { name: say("en", "Account.prompt.later") }).click();
  await expect(offer).toHaveCount(0);
  // "Later" lasts a week on this device.
  const later = (await context.cookies()).find((cookie) => cookie.name === "pylab-passkey-later");
  const week = Date.now() / 1000 + 7 * 24 * 60 * 60;
  expect(Math.abs((later?.expires ?? 0) - week)).toBeLessThan(120);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(offer).toHaveCount(0);

  // A week later (the cookie gone), it asks again: this time the passkey is made.
  await context.clearCookies({ name: "pylab-passkey-later" });
  await page.reload();
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: say("en", "Account.prompt.create") }).click();
  await expect(offer).toHaveCount(0);

  // F1 lists it; a second one from the account page.
  await page.goto("/en/app/account");
  const rows = page.getByTestId("passkey-row");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Passkey · ");
  await expect(offer).toHaveCount(0);
  // The same device again: WebAuthn refuses it, and the page says why.
  const add = page.getByRole("button", { name: say("en", "Account.passkeys.add") });
  await add.click();
  await expect(page.getByText(say("en", "Account.passkeys.alreadyHere"))).toBeVisible();
  await expect(rows).toHaveCount(1);
  // Another device (this one's authenticator gone, a new one in its place): added.
  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: first });
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options });
  await add.click();
  await expect(page.getByText(say("en", "Account.passkeys.added"))).toBeVisible();
  await expect(rows).toHaveCount(2);

  // Signed out, back in with the passkey alone.
  await page.getByRole("button", { name: say("en", "App.account"), exact: true }).click();
  await page.getByRole("menuitem", { name: say("en", "App.signOut") }).click();
  await page.waitForURL(/\/en$/);
  await page.goto("/en/sign-in?next=%2Fen%2Fapp%2Faccount");
  await page.getByRole("button", { name: say("en", "Auth.signIn.passkey") }).click();
  await page.waitForURL(/\/en\/app\/account$/);
  await expect(page.getByTestId("account-email")).toContainText(email);

  // Remove both, each after its confirmation.
  for (const left of [1, 0]) {
    await rows
      .first()
      .getByRole("button", { name: /^Remove / })
      .click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText(say("en", "Account.passkeys.removeTitle"));
    await confirm.getByRole("button", { name: say("en", "Account.passkeys.remove") }).click();
    await expect(rows).toHaveCount(left);
  }
  await expect(page.getByText(say("en", "Account.passkeys.none"))).toBeVisible();
  // No passkey left, and the offer stays off the account page: it only opens on Today.
  await expect(offer).toHaveCount(0);
});
