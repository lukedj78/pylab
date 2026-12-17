import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { skipProfileStep } from "./invitee";
import { codesTo, latestCode, signInWithCode } from "./outbox";

const GUEST = `guest-${Date.now()}@e2e.test`;
let inviteLink = "";

test.describe
  .serial("sign-in with the code and the invite flow", () => {
    test("the root admin signs in with the emailed code, a wrong one shows the tries left", async ({ page }) => {
      await page.goto("/en");
      await page.getByRole("link", { name: "Sign in" }).first().click();
      await expect(page.getByRole("heading", { name: "Sign in to PyLab" })).toBeVisible();
      await page.getByLabel("Email").fill(ADMIN_EMAIL);
      const before = (await codesTo(ADMIN_EMAIL)).length;
      await page.getByRole("button", { name: "Email me the code" }).click();
      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
      const code = await latestCode(ADMIN_EMAIL, before);

      const wrong = code === "000000" ? "111111" : "000000";
      await page.getByRole("textbox", { name: "Six-digit code" }).fill(wrong);
      await expect(page.getByText("That code is not right. You have 2 tries left.")).toBeVisible();

      // The whole code pasted at once fills the six boxes and signs in.
      await page.getByRole("textbox", { name: "Six-digit code" }).fill(code);
      // A first sign-in goes through "Your profile" (K1, profile.e2e.ts); a later one lands on Today.
      await skipProfileStep(page, "en");
      const session = await page.request.get("/api/auth/get-session");
      expect(await session.json()).toMatchObject({ user: { email: ADMIN_EMAIL, role: "admin" } });
    });

    test("the admin makes a one-time invite on the Invites page", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/admin/invites");
      await expect(page.getByRole("heading", { name: "Invites", exact: true })).toBeVisible();
      // No invite is made without an email.
      await page.getByRole("button", { name: "Create invite" }).click();
      // The refusal comes back from the server action, which then resets the form: typing before it would be wiped.
      await expect(page.getByText("This does not look like an email address.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Create invite" })).toBeEnabled();
      await expect(page.getByTestId("invite-link")).toHaveCount(0);
      await page.getByRole("textbox", { name: /Email/ }).fill("guest@pylab.test");
      await page.getByRole("button", { name: "Create invite" }).click();
      const link = page.getByTestId("invite-link");
      await expect(link).toBeVisible();
      inviteLink = `http://${((await link.locator("code").textContent()) ?? "").trim()}`;
      expect(inviteLink).toMatch(/\/en\/invite\/[A-Z2-9]{10}$/);
      await page.reload();
      await expect(page.getByTestId("invite-row").first()).toContainText("pending");
    });

    test("a guest opens the invite, creates the account with the code, and the link no longer works", async ({
      page,
    }) => {
      await page.goto(inviteLink);
      // Named after the admin once the admin has a display name (K1), "You have an invite" otherwise.
      await expect(
        page.getByRole("heading", { name: /^(You have an invite to PyLab|.+ invited you to PyLab)$/ }),
      ).toBeVisible();
      await page.getByLabel("Email").fill(GUEST);
      await page.getByRole("button", { name: "Create the account" }).click();
      await page.getByRole("textbox", { name: "Six-digit code" }).fill(await latestCode(GUEST));
      await skipProfileStep(page, "en");

      await page.goto(inviteLink);
      await expect(page.getByText("This invite has expired or has already been used.")).toBeVisible();
    });

    test("a guest who is not an admin gets the access-denied page", async ({ page }) => {
      await signInWithCode(page, GUEST);
      const response = await page.goto("/en/app/admin/users");
      expect(response?.status()).toBe(403);
      await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
    });

    test("the admin sees both people on the Users page", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/admin/users");
      await expect(page.getByTestId("admin-user-row").filter({ hasText: GUEST })).toContainText("active");
      await expect(page.getByTestId("admin-user-row").filter({ hasText: ADMIN_EMAIL })).toContainText("admin");
    });

    test("a stranger is told PyLab is by invitation only", async ({ page }) => {
      await page.goto("/it/sign-in");
      await page.getByLabel("Email").fill("stranger@e2e.test");
      await page.getByRole("button", { name: "Inviami il codice" }).click();
      await expect(page.getByText("Per ora PyLab è solo su invito.")).toBeVisible();
    });
  });
