import type { Page } from "@playwright/test";
import { EXAM_FIXTURE_FORMS, EXAM_FIXTURE_PROJECT } from "@pylab/curriculum";
import { EXAM_RULES_VERSION } from "@pylab/exam";
import { expect, test } from "./coverage";
import { asLearner, axe, handIn, userIdOf } from "./exam-steps";
import { freshEmail, type Lang, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * The P5 exam, the one that completes the scale (#3, boards E1–E4 with the final project of #166 and the "P5
 * completed" variant of #168), on the stand-in P5 exam the e2e server serves (EXAM_FIXTURES_E2E=1, packages/curriculum
 * exam/fixture.ts: the real exam is content, in the database) and the mock model as the assessor
 * (evals/mock-openai.mjs: every criterion met).
 *
 * E1 shows four parts and the final project. The attempt is stored with parts 1 and 3 carried, so the run asks the
 * three exercises and the project: a good project completes the scale (E3 "You completed P5"), a project that fails
 * its hidden tests is not passed (E4), and P5 stays the band earned either way.
 */
const lang: Lang = "en";
const form = EXAM_FIXTURE_FORMS.find((entry) => entry.band === "P5");
if (!form) throw new Error("no stand-in P5 form");

/** A new learner on the P5 path with P5 earned (by the P4 exam). */
async function p5Learner(page: Page, who: string) {
  const email = freshEmail(who);
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  // Today shows the first lesson once the P1 path is stored: only then can the profile move on to the P5 path.
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  const userId = await userIdOf(email);
  const moved = await asLearner(userId, (client) =>
    client.query(
      `update user_profiles set current_path = 'P5_TOP', earned_band = 'P5', overall_band = 'P5' where user_id = $1`,
      [userId],
    ),
  );
  expect(moved.rowCount).toBe(1);
  return userId;
}

/** A P5 attempt on version 1 with parts 1 and 3 carried, so the run asks part 2: the exercises and the project. */
async function startAttempt(userId: string) {
  await asLearner(userId, (client) =>
    client.query(
      `insert into exam_attempts (user_id, band, version, rules_version, carried) values ($1, 'P5', 1, $2, $3::jsonb)`,
      [userId, EXAM_RULES_VERSION, JSON.stringify(["read_code", "concepts", "debug"])],
    ),
  );
}

/** Hands in the three exercises right, then the project's code (or its start); waits for the result. */
async function sit(page: Page, project: string | null) {
  await page.goto("/en/app/exam/run");
  for (const id of form?.items.write_code ?? []) await handIn(page, lang, id);
  await expect(page.getByTestId("exam-part")).toHaveText(/^Exam P5 · .* · Final project$/);
  await expect(page.getByTestId("exam-project-brief")).toBeVisible();
  if (project !== null) await typeCode(page, lang, project);
  await page.getByTestId("exam-submit").click();
  await page.waitForURL(/\/en\/app\/exam\/result$/, { timeout: 90_000 });
}

test("E1 of the P5 exam shows four parts and the final project", async ({ page }) => {
  await p5Learner(page, "exam-p5-intro");
  await page.goto("/en/app/exam");
  await expect(page.getByTestId("exam-intro-part")).toHaveCount(4);
  await expect(page.getByTestId("exam-intro-part").nth(3)).toContainText(say(lang, "Exam.parts.4.title"));
  await expect(page.getByTestId("exam-intro-project")).toContainText(say(lang, "Exam.projectTitle"));
  await axe(page);
});

test("a good final project passes the P5 exam and completes the scale", async ({ page }) => {
  test.setTimeout(180_000);
  const userId = await p5Learner(page, "exam-p5-pass");
  await startAttempt(userId);
  await sit(page, EXAM_FIXTURE_PROJECT.solution);

  // E3, "P5 completed": no level above, the project with its tests and its review.
  await expect(page.getByTestId("exam-result-title")).toHaveText(/^You completed P5 · /);
  await expect(page.getByTestId("exam-result-exercises")).toContainText("3 of 3");
  await expect(page.getByTestId("exam-result-project-tests")).toContainText("4 of 4");
  await expect(page.getByTestId("exam-result-project-review")).toContainText("5 of 5");
  await expect(page.getByTestId("header-band")).toHaveText("P5");
  await axe(page);

  // The scale is complete: the exam page says so, in place of the exam waiting for the path.
  await page.goto("/en/app/exam");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^You completed P5 · /);
  await expect(page.getByText(say(lang, "Exam.completedText"))).toBeVisible();
  await expect(page.getByTestId("exam-not-ready")).toHaveCount(0);
});

test("a P5 final project that fails its hidden tests is not passed, and P5 stays the band earned", async ({ page }) => {
  test.setTimeout(180_000);
  const userId = await p5Learner(page, "exam-p5-miss");
  await startAttempt(userId);
  await sit(page, null);

  // E4: only the project is missing, so "almost there"; its review never asked; the band earned is still P5.
  await expect(page.getByTestId("exam-result-title")).toHaveText(say(lang, "ExamResult.almostTitle"));
  await expect(page.getByTestId("exam-result-lead")).toContainText(say(lang, "ExamResult.projectTestsLead"));
  await expect(page.getByTestId("exam-result-project-tests")).toContainText(/\d of 4/);
  await expect(page.getByTestId("exam-result-project-review")).toHaveCount(0);
  await expect(page.getByTestId("header-band")).toHaveText("P5");
  await axe(page);
});
