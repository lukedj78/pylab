import { examForm } from "@pylab/curriculum";
import { expect, test } from "./coverage";
import { answerClosed, axe, finishPath, handIn, own, userIdOf } from "./exam-steps";
import { freshEmail, type Lang, say, signUpWithInvite } from "./invitee";

/**
 * The level exam (#30, boards E1–E3) on the desktop: a learner on P1→P2 with every step done opens it from Today,
 * reads the rules (E1), answers part 1 in order, reloads and finds the same question of the same version, finds
 * paste refused in the editor, picks an exercise out of order, hands in every part on the server, and is promoted
 * to P2 (E3), with the earned band in the header; E1 then leads to the P2 exam, closed until the P2 lessons are done.
 * Axe on E1, E2 and E3.
 */
const lang: Lang = "en";

test("a learner at the end of the path takes the level exam and is promoted", async ({ page }) => {
  test.setTimeout(300_000);
  const email = freshEmail("exam");
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await page.waitForURL(/\/en\/app$/);
  const userId = await userIdOf(email);
  await finishPath(userId, "P1_P2");

  // Today: the path is done, the exam card leads to E1.
  await page.reload();
  await page.getByTestId("today-exam").click();
  await page.waitForURL(/\/en\/app\/exam$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Exam P1 · Foundations");
  await expect(page.getByTestId("exam-intro-part")).toHaveCount(3);
  await axe(page);
  await page.getByTestId("exam-start").click();
  await page.waitForURL(/\/en\/app\/exam\/run$/);

  const [attempt] = await own<{ version: number }>(
    userId,
    "select version from exam_attempts where user_id = $1 and finished_at is null",
  );
  const form = examForm("P1", attempt?.version ?? 0);
  if (!form) throw new Error("no form");
  const closed = [...form.items.read_code, ...form.items.concepts];

  // E2, part 1: closed questions in order, with the part and the suggested time in the header.
  await expect(page.getByTestId("exam-part")).toHaveText("Exam P1 · Part 1 of 3");
  await expect(page.getByTestId("exam-timer")).toHaveText(/1[45]:\d\d/);
  await axe(page);
  for (const id of closed.slice(0, 3)) await answerClosed(page, id);
  await expect(page.getByText("Question 4 of 12")).toBeVisible();

  // A reload resumes the same question of the same version.
  await page.reload();
  await expect(page.getByText("Question 4 of 12")).toBeVisible();
  for (const id of closed.slice(3)) await answerClosed(page, id);

  // Part 2: paste is refused; an exercise can be picked out of order; every hand-in is final.
  await expect(page.getByTestId("exam-part")).toHaveText("Exam P1 · Part 2 of 3");
  await expect(page.getByTestId("exam-paste-off")).toHaveText("Paste off");
  const editor = page.getByRole("textbox", { name: say(lang, "Lesson.codeEditor") });
  await editor.click();
  await editor.evaluate((node) => {
    const data = new DataTransfer();
    data.setData("text/plain", "print('pasted')");
    node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(editor).not.toContainText("pasted");
  await axe(page);

  const [first, second, third, fourth] = form.items.write_code as [string, string, string, string];
  await page.getByTestId("exam-tab").nth(1).click();
  await page.waitForURL(/item=/);
  await handIn(page, lang, third);
  await expect(page.getByTestId("exam-tab-done")).toHaveCount(1);
  for (const id of [first, second, fourth]) await handIn(page, lang, id);

  // Part 3: the bugs, then the result.
  await expect(page.getByTestId("exam-part")).toHaveText("Exam P1 · Part 3 of 3");
  for (const id of form.items.debug) await handIn(page, lang, id);
  await page.waitForURL(/\/en\/app\/exam\/result$/, { timeout: 60_000 });

  // E3: promoted, every part passed, the earned band in the header.
  await expect(page.getByTestId("exam-result-title")).toHaveText("Promoted: you are now P2 · Basics");
  await expect(page.getByTestId("exam-earned-band")).toHaveText("P2");
  await expect(page.getByTestId("exam-result-part-1")).toContainText("100%");
  await expect(page.getByTestId("exam-result-part-2")).toContainText("4 of 4");
  await expect(page.getByTestId("exam-result-part-3")).toContainText("2 of 2");
  await expect(page.getByTestId("header-band")).toHaveText("P2");
  await axe(page);

  // E1 now leads to the P2 exam, closed until the lessons of the P2 path are done.
  await page.goto("/en/app/exam");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Exam P2 · Basics");
  await expect(page.getByTestId("exam-not-ready")).toBeVisible();

  // Today offers the P2 path's first lesson, not an exam.
  await page.goto("/en/app");
  await expect(page.getByTestId("header-band")).toHaveText("P2");
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  await expect(page.getByTestId("today-exam")).toHaveCount(0);
  await axe(page);
});
