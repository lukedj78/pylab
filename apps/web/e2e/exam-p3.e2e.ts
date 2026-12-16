import type { Page } from "@playwright/test";
import type { ExamForm } from "@pylab/curriculum";
import { expect, test } from "./coverage";
import { fake } from "./curriculum.ts";
import { answerClosed, asLearner, axe, finishPath, handIn, own, userIdOf } from "./exam-steps";
import { freshEmail, type Lang, say, signUpWithInvite } from "./invitee";

/**
 * The P3 level exam (#147, boards E1–E4) on the desktop: a learner who earned P3 and did every step of P3→P4 finds the
 * exam ready on Today, sits the version drawn for them and, all right, becomes P4 (E3); P4 has no lessons yet, so E1
 * and Today show the level earned. A learner who gets everything wrong is not promoted (E4) and keeps P3.
 */
const lang: Lang = "en";

/** A new learner on P3→P4 with P3 earned and every step of the path done, on Today. */
async function readyP3Learner(page: Page, who: string) {
  const email = freshEmail(who);
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  // Today shows the first lesson once the P1 path is stored: only then can the profile move on to P3→P4.
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  const userId = await userIdOf(email);
  const moved = await asLearner(userId, (client) =>
    client.query(
      `update user_profiles set current_path = 'P3_P4', earned_band = 'P3', overall_band = 'P3' where user_id = $1`,
      [userId],
    ),
  );
  expect(moved.rowCount).toBe(1);
  await finishPath(userId, "P3_P4");
  await page.reload();
  return userId;
}

/** Opens the exam from Today and starts it; returns the version drawn. */
async function startFromToday(page: Page, userId: string) {
  await page.getByTestId("today-exam").click();
  await page.waitForURL(/\/en\/app\/exam$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Exam P3 · Intermediate");
  await expect(page.getByTestId("exam-intro-part")).toHaveCount(3);
  await page.getByTestId("exam-start").click();
  await page.waitForURL(/\/en\/app\/exam\/run$/);
  const [attempt] = await own<{ band: string; version: number }>(
    userId,
    "select band, version from exam_attempts where user_id = $1 and finished_at is null",
  );
  expect(attempt?.band).toBe("P3");
  const form = fake.examForm("P3", attempt?.version ?? 0);
  if (!form) throw new Error("no form");
  return form;
}

/** Answers every item of the form in order: right, or wrong everywhere (closed items off the key, code as it starts). */
async function sit(page: Page, form: ExamForm, right: boolean) {
  await expect(page.getByTestId("exam-part")).toHaveText("Exam P3 · Part 1 of 3");
  for (const id of [...form.items.read_code, ...form.items.concepts]) await answerClosed(page, id, right);
  await expect(page.getByTestId("exam-part")).toHaveText("Exam P3 · Part 2 of 3");
  for (const id of form.items.write_code) await handIn(page, lang, id, right);
  await expect(page.getByTestId("exam-part")).toHaveText("Exam P3 · Part 3 of 3");
  for (const id of form.items.debug) await handIn(page, lang, id, right);
  await page.waitForURL(/\/en\/app\/exam\/result$/, { timeout: 60_000 });
}

test("a learner at the end of P3→P4 passes the P3 exam and becomes P4", async ({ page }) => {
  test.setTimeout(300_000);
  const userId = await readyP3Learner(page, "exam-p3");
  const form = await startFromToday(page, userId);
  await sit(page, form, true);

  // E3: promoted to P4, every part passed; P4 has no lessons in the fake curriculum.
  await expect(page.getByTestId("exam-result-title")).toHaveText("Promoted: you are now P4 · Advanced");
  await expect(page.getByTestId("exam-earned-band")).toHaveText("P4");
  await expect(page.getByTestId("exam-result-part-1")).toContainText("100%");
  await expect(page.getByTestId("exam-result-part-2")).toContainText("4 of 4");
  await expect(page.getByTestId("exam-result-part-3")).toContainText("2 of 2");
  await expect(page.getByTestId("header-band")).toHaveText("P4");
  await axe(page);

  // The P3 exam opens the AI branch: the first time, the way on is its opening screen (N4, #16).
  await expect(page.getByTestId("exam-result-continue")).toHaveText("Discover the AI branch");
  await page.getByTestId("exam-result-continue").click();
  await page.waitForURL(/\/en\/app\/ai$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Now you can learn Python for AI");
  await expect(page.getByTestId("ai-opening-start")).toHaveText("Start with data (A1)");
  await axe(page);
  // Seen once: E3 now leads back to Today, and the branch stays on Percorso.
  await page.goto("/en/app/exam/result");
  await expect(page.getByTestId("exam-result-continue")).toHaveText("Back to Today");
  await page.goto("/en/app/ai");
  await page.getByTestId("ai-opening-start").click();
  await page.waitForURL(new RegExp(`/en/app/lesson/${fake.aiModules[0]?.lessons[0]?.id}$`));

  // E1 says the level is earned, and Today shows it instead of the exam (#99).
  await page.goto("/en/app/exam");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are P4 · Advanced");
  await page.goto("/en/app");
  await expect(page.getByTestId("today-exam-passed")).toBeVisible();
  await expect(page.getByTestId("today-earned-band")).toContainText("P4");
  await expect(page.getByTestId("today-exam")).toHaveCount(0);
});

test("a learner who misses every part of the P3 exam is not promoted and keeps P3", async ({ page }) => {
  test.setTimeout(300_000);
  const userId = await readyP3Learner(page, "exam-p3-miss");
  const form = await startFromToday(page, userId);
  await sit(page, form, false);

  // E4: not passed, no part passed, the band earned is still P3.
  await expect(page.getByTestId("exam-result-title")).toHaveText("Not passed this time: exam P3");
  await expect(page.getByTestId("exam-earned-band")).toHaveCount(0);
  await expect(page.getByTestId("exam-result-part-1")).toHaveText(/not passed · 0%/);
  await expect(page.getByTestId("exam-result-part-2")).toContainText("0 of 4");
  await expect(page.getByTestId("exam-result-part-3")).toContainText("0 of 2");
  await expect(page.getByTestId("header-band")).toHaveText("P3");
  await axe(page);

  // E1: the next attempt waits.
  await page.goto("/en/app/exam");
  await expect(page.getByTestId("exam-retake-closed")).toBeVisible();
});
