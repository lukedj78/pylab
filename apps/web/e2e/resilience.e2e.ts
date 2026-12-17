import type { Page } from "@playwright/test";
import { expect, test } from "./coverage";
import { fake, lessonOf } from "./curriculum.ts";
import { freshEmail, makeInvite, say, signUpWithInvite, typeCode } from "./invitee";
import { codesTo, latestCode } from "./outbox";

/**
 * What the lesson does when something goes wrong (#54): offline (X4), Python not starting in the browser (X7), the
 * session ending mid-exercise (X6), and an expired invite (A4). Each test has its own invited learner.
 */

/** A new learner on lesson 1's first exercise (ex-p1-01), Python ready. */
async function onFirstExercise(page: Page, who: string) {
  const email = freshEmail(who);
  await signUpWithInvite(page, "en", email);
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  await page.goto("/en/app/lesson/p1-m1-l1");
  await page.getByTestId("next-step").click();
  await page.getByRole("radio").first().click();
  await page.getByTestId("check").click();
  await page.getByTestId("next-step").click();
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  return email;
}

const exercise = fake.getItem("ex-p1-01");
if (!exercise || !("solution" in exercise)) throw new Error("ex-p1-01 is not a code item");
const SOLUTION = exercise.solution;

test("X4: offline, the check runs in the browser and is saved when the network is back", async ({ page, context }) => {
  await onFirstExercise(page, "offline");
  await context.setOffline(true);
  await expect(page.getByText(say("en", "Lesson.offlineTitle"))).toBeVisible();
  await typeCode(page, "en", SOLUTION);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("check-queued")).toContainText("1 of 1 tests");
  // Moving on needs the server's confirmation: not while offline.
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  await context.setOffline(false);
  await expect(page.getByText(say("en", "Lesson.offlineTitle"))).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("pylab:pending-checks"))).toBeNull();
  // The server's answer replaces the offline preview on screen: only now is the exercise solved and Next opens.
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", "passed");
  await expect(page.getByTestId("next-step")).toBeEnabled();
  // Saved on the server: after a reload the exercise is solved and the learner can move on.
  await page.reload();
  await expect(page.getByTestId("next-step")).toBeEnabled({ timeout: 45_000 });
});

test("X7: Python cannot start in the browser, the lesson goes on on the server", async ({ page }) => {
  await page.route("**/pyodide/**", (route) => route.abort());
  await signUpWithInvite(page, "en", freshEmail("no-python"));
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  await page.goto("/en/app/lesson/p1-m1-l1");
  await expect(page.getByText(say("en", "Lesson.pythonFailedTitle"))).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("continue-on-server").click();
  await page.getByRole("button", { name: /^Run/ }).click();
  await expect(page.getByTestId("output")).toContainText(lessonOf("p1-m1-l1").discover.example.stdout);
});

test("X6: the session ends mid-exercise, the code stays and the learner signs back in from the dialog", async ({
  page,
  context,
}) => {
  const email = await onFirstExercise(page, "expired");
  await typeCode(page, "en", SOLUTION);
  await context.clearCookies();
  await page.getByTestId("check").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(say("en", "SessionExpired.title"))).toBeVisible();
  // The code is still on the page, under the dialog: nothing reloaded.
  await expect(page.getByRole("textbox", { name: say("en", "Lesson.codeEditor"), includeHidden: true })).toContainText(
    SOLUTION.split("\n")[0] ?? "",
  );

  const before = (await codesTo(email)).length;
  await dialog.getByRole("button", { name: say("en", "SessionExpired.withCode") }).click();
  await dialog.getByLabel(say("en", "Auth.fields.email")).fill(email);
  await dialog.getByLabel(say("en", "Auth.fields.email")).press("Enter");
  await dialog.getByRole("textbox", { name: say("en", "Auth.code.label") }).fill(await latestCode(email, before));
  await expect(dialog).toHaveCount(0);
  // Back in, the same code checks and saves.
  await page.getByTestId("check").click();
  await expect(page.getByTestId("next-step")).toBeEnabled();
});

test("A4: an expired invite says so and opens no account", async ({ page }) => {
  await page.goto(`/en/invite/${await makeInvite({ expired: true })}`);
  await expect(page.getByText(say("en", "Invite.expired.body"))).toBeVisible();
  await expect(page.getByLabel(say("en", "Auth.fields.email"))).toHaveCount(0);
  await expect(page.getByRole("button", { name: say("en", "Invite.submit") })).toHaveCount(0);
});
