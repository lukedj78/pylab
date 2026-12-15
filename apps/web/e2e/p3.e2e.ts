import type { Page } from "@playwright/test";
import { getItem } from "@pylab/curriculum";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * Band P3 (#146): a learner moves to the P3→P4 path, Today offers the first lesson of the first module, its example
 * runs in the browser, closed answers are checked, and an exercise that asks for a list comprehension is not solved by
 * a loop that prints the right output (requires), but is by the reference solution. The lesson's flow is the same one
 * P1 and P2 have; this is the proof that P3's data goes through it.
 */
const lang = "en";

/** Answers a closed item with its key, then checks it and moves on. */
async function answerClosed(page: Page, id: string) {
  const item = getItem(id);
  if (!item || !("answer" in item)) throw new Error(`${id} is not a closed item`);
  await page.getByRole("radio").nth(item.answer).click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("closed-feedback")).toBeVisible();
  await page.getByTestId("next-step").click();
}

test("a P3 lesson: the path, the example, closed answers, and an exercise that requires a list comprehension", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signUpWithInvite(page, lang, freshEmail("p3"));
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByRole("heading", { name: "Your first program" })).toBeVisible();

  // The Path page lets the learner choose P3→P4, which now has lessons: five modules.
  await page.goto("/en/app/path");
  await page.getByTestId("change-path").click();
  await expect(page.getByTestId("path-choice-P3_P4").getByRole("radio")).toBeEnabled();
  await page.getByTestId("path-choice-P3_P4").click();
  await page.getByTestId("change-path-confirm").click();
  await expect(page.getByTestId("path-title")).toHaveText("P3 · Intermediate");
  const modules = page.getByTestId("path-module");
  await expect(modules).toHaveCount(5);
  await expect(modules.first()).toHaveAttribute("data-status", "current");
  await expect(modules.first()).toContainText("0/4 lessons");

  // Today offers the first lesson of P3, and its example runs in the browser.
  await page.goto("/en/app");
  await expect(page.getByRole("heading", { name: "A list in one line" })).toBeVisible();
  await page.getByTestId("continue-lesson").click();
  await page.waitForURL(/\/en\/app\/lesson\/p3-m1-l1$/);
  const run = page.getByRole("button", { name: /^Run/ });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText("[20, 40, 60]");
  await page.getByTestId("next-step").click();

  // Practice: a predicted output and a multiple choice, then the exercise.
  await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
  await answerClosed(page, "out-p3-01");
  await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
  await answerClosed(page, "mc-p3-01");
  await expect(page.getByText("Exercise 3 of 3")).toBeVisible();

  // ex-p3-01 asks for a list comprehension: a loop that prints the right output is not enough.
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(
    page,
    lang,
    [
      "n = int(input())",
      "numbers = []",
      "for i in range(n):",
      "    numbers.append(int(input()))",
      "doubled = []",
      "for x in numbers:",
      "    doubled.append(x * 2)",
      "print(doubled)",
    ].join("\n"),
  );
  await page.getByTestId("check").click();
  const verdict = page.getByTestId("verdict");
  await expect(verdict).toHaveAttribute("data-verdict", "missing");
  await expect(verdict).toContainText("The output is right, but the exercise asks you to use: a list comprehension.");
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  const exercise = getItem("ex-p3-01");
  if (!exercise || !("solution" in exercise)) throw new Error("ex-p3-01 is not a code item");
  await typeCode(page, lang, exercise.solution);
  await page.getByTestId("check").click();
  await expect(verdict).toHaveAttribute("data-verdict", "passed");
  await page.getByTestId("next-step").click();

  // The check step: the bug is fixed with the reference solution, and the lesson ends.
  const bug = getItem("bug-p3-01");
  if (!bug || !("solution" in bug)) throw new Error("bug-p3-01 is not a bug item");
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, lang, bug.solution);
  await page.getByTestId("check").click();
  // It has a hidden test: the server grades it (#181).
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", "passed", { timeout: 30_000 });
  await page.getByTestId("next-step").click();
  // The end of the lesson is its own page (C5, #27).
  await expect(page).toHaveURL(/\/en\/app\/lesson\/p3-m1-l1\/done/);
  await expect(page.getByTestId("lesson-done-title")).toHaveText("A list in one line: done");
  await page.getByTestId("back-to-today").click();
  await expect(page.getByRole("heading", { name: "Keeping only some items" })).toBeVisible();
});
