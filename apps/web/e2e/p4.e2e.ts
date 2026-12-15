import type { Page } from "@playwright/test";
import { getItem } from "@pylab/curriculum";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * Band P4 (#165): a learner moves to the P4→P5 path, Today offers the first lesson of the first module, its example
 * runs in the browser, closed answers are checked, and an exercise that asks for yield is not solved by a function that
 * returns the right list (requires), but is by the reference solution. A second test goes through an async lesson:
 * its example and its exercise run on the server sandbox, because Pyodide cannot run asyncio (#163).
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

/** The reference solution of a code item, typed into the editor and checked. */
async function solve(page: Page, id: string) {
  const item = getItem(id);
  if (!item || !("solution" in item)) throw new Error(`${id} is not a code item`);
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, lang, item.solution);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", "passed", { timeout: 45_000 });
  await page.getByTestId("next-step").click();
}

test("a P4 lesson: the path, the example, closed answers, and an exercise that requires yield", async ({ page }) => {
  test.setTimeout(180_000);
  await signUpWithInvite(page, lang, freshEmail("p4"));
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByRole("heading", { name: "Your first program" })).toBeVisible();

  // The Path page lets the learner choose P4→P5, which now has lessons: five modules.
  await page.goto("/en/app/path");
  await page.getByTestId("change-path").click();
  await expect(page.getByTestId("path-choice-P4_P5").getByRole("radio")).toBeEnabled();
  await page.getByTestId("path-choice-P4_P5").click();
  await page.getByTestId("change-path-confirm").click();
  await expect(page.getByTestId("path-title")).toHaveText("P4 · Advanced");
  const modules = page.getByTestId("path-module");
  await expect(modules).toHaveCount(5);
  await expect(modules.first()).toHaveAttribute("data-status", "current");
  await expect(modules.first()).toContainText("0/4 lessons");

  // Today offers the first lesson of P4, and its example runs in the browser.
  await page.goto("/en/app");
  await expect(page.getByRole("heading", { name: "A function that pauses" })).toBeVisible();
  await page.getByTestId("continue-lesson").click();
  await page.waitForURL(/\/en\/app\/lesson\/p4-m1-l1$/);
  const run = page.getByRole("button", { name: /^Run/ });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText("Liftoff");
  await page.getByTestId("next-step").click();

  // Practice: a predicted output and a multiple choice, then the exercise.
  await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
  await answerClosed(page, "out-p4-01");
  await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
  await answerClosed(page, "mc-p4-01");
  await expect(page.getByText("Exercise 3 of 3")).toBeVisible();

  // ex-p4-01 asks for yield: a function that returns the right squares as a list is not enough.
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(
    page,
    lang,
    [
      "def squares(n):",
      "    return [i * i for i in range(1, n + 1)]",
      "",
      "n = int(input())",
      "for value in squares(n):",
      "    print(value)",
    ].join("\n"),
  );
  await page.getByTestId("check").click();
  const verdict = page.getByTestId("verdict");
  await expect(verdict).toHaveAttribute("data-verdict", "missing");
  await expect(verdict).toContainText("The output is right, but the exercise asks you to use: yield.");
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  await solve(page, "ex-p4-01");

  // The check step: the bug is fixed with the reference solution, and the lesson ends.
  await solve(page, "bug-p4-01");
  // The end of the lesson is its own page (C5, #27).
  await expect(page).toHaveURL(/\/en\/app\/lesson\/p4-m1-l1\/done/);
  await expect(page.getByTestId("lesson-done-title")).toBeVisible();
  await page.getByTestId("back-to-today").click();
  await expect(page.getByRole("heading", { name: "next() and the memory of a generator" })).toBeVisible();
});

test("an async P4 lesson: the example and the exercise run on the server", async ({ page }) => {
  test.setTimeout(180_000);
  await signUpWithInvite(page, lang, freshEmail("p4-async"));
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByRole("heading", { name: "Your first program" })).toBeVisible();

  // The first async lesson of P4 (module 5): its example imports asyncio, so "Run" goes to the server sandbox.
  await page.goto("/en/app/lesson/p4-m5-l1");
  await expect(page.getByRole("heading", { name: "async def and await" })).toBeVisible();
  const run = page.getByRole("button", { name: /^Run/ });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText("Hello Ada", { timeout: 45_000 });
  await page.getByTestId("next-step").click();

  await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
  await answerClosed(page, "out-p4-17");
  await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
  await answerClosed(page, "mc-p4-17");
  await expect(page.getByText("Exercise 3 of 3")).toBeVisible();

  // ex-p4-17: a first try that returns the wrong number is not solved on the server; the reference solution passes.
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(
    page,
    lang,
    [
      "import asyncio",
      "",
      "async def fetch(n):",
      "    await asyncio.sleep(0.01)",
      "    return n + n",
      "",
      "async def main():",
      "    n = int(input())",
      "    print(await fetch(n))",
      "",
      "asyncio.run(main())",
    ].join("\n"),
  );
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", /^(almost|not_yet)$/, { timeout: 45_000 });
  await solve(page, "ex-p4-17");

  // The check step: the missing await is fixed with the reference solution, and the lesson ends.
  await solve(page, "bug-p4-17");
  await expect(page).toHaveURL(/\/en\/app\/lesson\/p4-m5-l1\/done/);
  await expect(page.getByTestId("lesson-done-title")).toBeVisible();
});
