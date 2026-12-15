import type { Page } from "@playwright/test";
import { EXAM_FIXTURE_FORMS, EXAM_FIXTURE_PROJECT } from "@pylab/curriculum";
import { EXAM_RULES_VERSION } from "@pylab/exam";
import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { asLearner, axe, handIn, sql, userIdOf } from "./exam-steps";
import { freshEmail, type Lang, say, signUpWithInvite, typeCode } from "./invitee";
import { signInWithCode } from "./outbox";

/**
 * The P4–P5 exam's final project (#166, boards E1, E2-progetto, E2-valutazione, E3, E4-progetto), on the stand-in P4
 * exam the e2e server serves (EXAM_FIXTURES_E2E=1, packages/curriculum exam/fixture.ts) and the mock model as the
 * assessor (evals/mock-openai.mjs: every criterion met, two not met when the project defines `f`).
 *
 * E1 shows four parts and the final project. The attempt is stored with parts 1 and 3 carried, so the run asks the
 * three exercises and the project: a good project promotes to P5 (E3), a project that fails its hidden tests or one
 * the review finds poorly written is not passed (E4), each with its own reason.
 */
const lang: Lang = "en";
const form = EXAM_FIXTURE_FORMS[0];
if (!form) throw new Error("no stand-in P4 form");

/** A new learner on P4→P5 with P4 earned (`who` names a fresh address, or is one). */
async function p4Learner(page: Page, who: string) {
  const email = who.includes("@") ? who : freshEmail(who);
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  const userId = await userIdOf(email);
  const moved = await asLearner(userId, (client) =>
    client.query(
      `update user_profiles set current_path = 'P4_P5', earned_band = 'P4', overall_band = 'P4' where user_id = $1`,
      [userId],
    ),
  );
  expect(moved.rowCount).toBe(1);
  return userId;
}

/**
 * The attempt E1 would start at the end of the P4→P5 lessons, which the fake curriculum does not have: version 1, the current rules,
 * parts 1 and 3 carried from an earlier attempt, so the run asks part 2 (the exercises and the project).
 */
async function startAttempt(userId: string) {
  await asLearner(userId, (client) =>
    client.query(
      `insert into exam_attempts (user_id, band, version, rules_version, carried) values ($1, 'P4', 1, $2, $3::jsonb)`,
      [userId, EXAM_RULES_VERSION, JSON.stringify(["read_code", "concepts", "debug"])],
    ),
  );
}

/** Hands in the three exercises right, then the project's code; waits for the result (E3 or E4). */
async function sit(page: Page, project: string | null) {
  await page.goto("/en/app/exam/run");
  for (const id of form?.items.write_code ?? []) await handIn(page, lang, id);

  // E2-progetto: the brief, its sections, and the editor; the steps above show the exercises done.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(EXAM_FIXTURE_PROJECT.title.en);
  await expect(page.getByTestId("exam-part")).toContainText("Final project");
  await expect(page.getByTestId("exam-project-brief")).toContainText("What to compute");
  await expect(page.getByTestId("exam-steps")).toBeVisible();
  await expect(page.getByTestId("exam-submit")).toHaveText(say(lang, "Exam.submitProject"));
  await axe(page);
  if (project !== null) await typeCode(page, lang, project);
  await page.getByTestId("exam-submit").click();
  await page.waitForURL(/\/en\/app\/exam\/result$/, { timeout: 90_000 });
}

test("E1 of P4→P5 shows four parts and the final project", async ({ page }) => {
  await p4Learner(page, "exam-p4-intro");
  await page.goto("/en/app/exam");
  await expect(page.getByTestId("exam-intro-part")).toHaveCount(4);
  await expect(page.getByTestId("exam-intro-part").nth(3)).toContainText(say(lang, "Exam.parts.4.title"));
  await expect(page.getByTestId("exam-intro-project")).toContainText(say(lang, "Exam.projectTitle"));
  await expect(page.getByTestId("exam-not-ready")).toBeVisible();
  await axe(page);
});

test("a good final project promotes to P5, with the review of its code", async ({ page }) => {
  test.setTimeout(180_000);
  const userId = await p4Learner(page, "exam-p4-pass");
  await startAttempt(userId);
  await sit(page, EXAM_FIXTURE_PROJECT.solution);

  // E3: every part passed, part 2 with its exercises, the project's tests and its review.
  await expect(page.getByTestId("exam-result-title")).toHaveText(/^Promoted: you are now P5/);
  await expect(page.getByTestId("exam-result-part-2")).toContainText(say(lang, "ExamResult.writePassed"));
  await expect(page.getByTestId("exam-result-exercises")).toContainText("3 of 3");
  await expect(page.getByTestId("exam-result-project-tests")).toContainText("4 of 4");
  await expect(page.getByTestId("exam-result-project-review")).toContainText("5 of 5");
  await expect(page.getByTestId("exam-review-good").getByTestId("exam-review-note")).toHaveCount(5);
  await expect(page.getByTestId("exam-review-improve")).toHaveCount(0);
  await expect(page.getByTestId("header-band")).toHaveText("P5");
  await axe(page);
});

test("a final project that fails its hidden tests is not passed, and the review is never asked", async ({ page }) => {
  test.setTimeout(180_000);
  const userId = await p4Learner(page, "exam-p4-tests");
  await startAttempt(userId);
  await sit(page, null);

  // E4-progetto: the exercises are enough, the project's tests are not; no review of a program that does not work.
  await expect(page.getByTestId("exam-result-lead")).toContainText(say(lang, "ExamResult.projectTestsLead"));
  await expect(page.getByTestId("exam-result-part-2")).toContainText(say(lang, "ExamResult.writeToRepeat"));
  await expect(page.getByTestId("exam-result-exercises")).toContainText("3 of 3");
  await expect(page.getByTestId("exam-result-project-tests")).toContainText(/\d of 4/);
  await expect(page.getByTestId("exam-result-project-review")).toHaveCount(0);
  await expect(page.getByTestId("exam-project-review")).toHaveCount(0);
  await expect(page.getByTestId("header-band")).toHaveText("P4");
  await axe(page);
});

test("a working final project the review finds hard to read is not passed, with what to improve", async ({ page }) => {
  test.setTimeout(180_000);
  const userId = await p4Learner(page, "exam-p4-review");
  await startAttempt(userId);
  // The reference solution with its parser called `f`: the same behaviour, a name that says nothing.
  await sit(page, EXAM_FIXTURE_PROJECT.solution.replaceAll("parse_booking", "f"));

  // E4-progetto: the tests pass, the review meets 3 criteria of 5 when 4 are needed; what to improve comes first.
  await expect(page.getByTestId("exam-result-lead")).toContainText(say(lang, "ExamResult.projectRubricLead"));
  await expect(page.getByTestId("exam-result-project-tests")).toContainText("4 of 4");
  await expect(page.getByTestId("exam-result-project-review")).toContainText("3 of 5 · 4 needed");
  await expect(page.getByTestId("exam-review-improve").getByTestId("exam-review-note")).toHaveCount(2);
  await expect(page.getByTestId("exam-review-good").getByTestId("exam-review-note")).toHaveCount(3);
  await expect(page.getByTestId("header-band")).toHaveText("P4");
  await axe(page);
});

test("a stuck review waits for a person, and an admin resumes it", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const email = freshEmail("exam-p4-stuck");
  const userId = await p4Learner(page, email);
  await startAttempt(userId);
  // The mock model refuses this project's first two drafts (evals/mock-openai.mjs): run 1 fails.
  await page.goto("/en/app/exam/run");
  for (const id of form?.items.write_code ?? []) await handIn(page, lang, id);
  await expect(page.getByTestId("exam-project-brief")).toBeVisible();
  await typeCode(page, lang, `# mock: refuse twice ${email}\n${EXAM_FIXTURE_PROJECT.solution}`);
  await page.getByTestId("exam-submit").click();

  // E2-errore: the project and its tests are kept, the result waits for a person; never a made-up verdict.
  await expect(page.getByTestId("exam-assessing-title")).toHaveText(say(lang, "ExamAssessment.stuckTitle"), {
    timeout: 60_000,
  });
  await expect(page.getByTestId("exam-assessing-steps")).toContainText("4 of 4");
  await axe(page);

  // I1: the admin resumes the assessment from the run that failed; the action is recorded.
  const admin = await (await browser.newContext()).newPage();
  await signInWithCode(admin, ADMIN_EMAIL);
  await admin.goto("/en/app/admin/users");
  const row = admin.getByTestId("admin-user-row").filter({ hasText: email });
  await row.getByRole("button", { name: `Actions for ${email}` }).click();
  await admin.getByRole("menuitem", { name: say(lang, "AdminUsers.actions.reassess") }).click();
  await admin
    .getByRole("dialog")
    .getByRole("button", { name: say(lang, "AdminUsers.dialogs.reassess.confirm") })
    .click();
  await expect(admin.getByRole("dialog")).toContainText(say(lang, "AdminUsers.reassess.resumed"));
  const audit = await sql<{ action: string }>(
    "select action from admin_audit where target_user_id = $1 and action = 'exam-reassess'",
    [userId],
  );
  expect(audit).toHaveLength(1);

  // The learner's page finds the result once the new runs decide: promoted.
  await page.waitForURL(/\/en\/app\/exam\/result$/, { timeout: 90_000 });
  await expect(page.getByTestId("exam-result-title")).toHaveText(/^Promoted: you are now P5/);
});
