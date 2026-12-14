import { ADMIN_EMAIL } from "../playwright.config";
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
      await row.getByRole("button", { name: "Revoke" }).click();
      await expect(row).toContainText("revoked");
    });
  });
