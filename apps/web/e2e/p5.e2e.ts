import type { Page } from "@playwright/test";
import { getItem } from "@pylab/curriculum";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * Band P5 (#169): a learner moves to the P5 path, which closes the scale, and Today offers the first lesson of the
 * first module. The threaded lessons (concurrency) run on the server sandbox, because Pyodide has no threads (#163):
 * the example, and an exercise that asks for a thread, which a program with no thread does not solve. Packaging and
 * metaprogramming run in the browser. A performance exercise has a hidden big test: the slow starting code is right on
 * the small ones and does not pass, the reference solution does.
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
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", "passed", { timeout: 60_000 });
  await page.getByTestId("next-step").click();
}

/** Signs up, leaves the first P1 lesson alone, and opens a lesson by its address. */
async function startAt(page: Page, tag: string, lessonId: string, title: string) {
  await signUpWithInvite(page, lang, freshEmail(tag));
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByRole("heading", { name: "Your first program" })).toBeVisible();
  await page.goto(`/en/app/lesson/${lessonId}`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

test("the P5 path and a threaded lesson: the example and the exercise run on the server", async ({ page }) => {
  test.setTimeout(240_000);
  await signUpWithInvite(page, lang, freshEmail("p5"));
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByRole("heading", { name: "Your first program" })).toBeVisible();

  // The Path page lets the learner choose the P5 path, which closes the scale: four modules.
  await page.goto("/en/app/path");
  await page.getByTestId("change-path").click();
  await expect(page.getByTestId("path-choice-P5_TOP").getByRole("radio")).toBeEnabled();
  await page.getByTestId("path-choice-P5_TOP").click();
  await page.getByTestId("change-path-confirm").click();
  await expect(page.getByTestId("path-title")).toHaveText("P5 · Expert");
  const modules = page.getByTestId("path-module");
  await expect(modules).toHaveCount(4);
  await expect(modules.first()).toHaveAttribute("data-status", "current");
  await expect(modules.first()).toContainText("0/5 lessons");

  // Today offers the first lesson of P5. Its example starts threads, so "Run" goes to the server sandbox.
  await page.goto("/en/app");
  await expect(page.getByRole("heading", { name: "Threads and join" })).toBeVisible();
  await page.getByTestId("continue-lesson").click();
  await page.waitForURL(/\/en\/app\/lesson\/p5-m1-l1$/);
  const run = page.getByRole("button", { name: /^Run/ });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText("['A', 'B', 'C']", { timeout: 45_000 });
  await page.getByTestId("next-step").click();

  await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
  await answerClosed(page, "out-p5-01");
  await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
  await answerClosed(page, "mc-p5-01");
  await expect(page.getByText("Exercise 3 of 3")).toBeVisible();

  // ex-p5-01 asks for a thread: the right output from a program with no thread is not enough.
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, lang, ["n = int(input())", "print(*[i * i for i in range(n)])"].join("\n"));
  await page.getByTestId("check").click();
  const verdict = page.getByTestId("verdict");
  await expect(verdict).toHaveAttribute("data-verdict", "missing", { timeout: 60_000 });
  await expect(verdict).toContainText(
    "The output is right, but the exercise asks you to use: a thread (threading.Thread).",
  );
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  await solve(page, "ex-p5-01");

  // The check step: the missing join is fixed with the reference solution, and the lesson ends.
  await solve(page, "bug-p5-01");
  // The end of the lesson is its own page (C5, #27).
  await expect(page).toHaveURL(/\/en\/app\/lesson\/p5-m1-l1\/done/);
  await expect(page.getByTestId("lesson-done-title")).toBeVisible();
  await page.getByTestId("back-to-today").click();
  await expect(page.getByRole("heading", { name: "Shared data and Lock" })).toBeVisible();
});

test("a packaging lesson runs in the browser: tomllib reads a project", async ({ page }) => {
  test.setTimeout(180_000);
  await startAt(page, "p5-pkg", "p5-m2-l3", "pyproject.toml with tomllib");
  const run = page.getByRole("button", { name: /^Run/ });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText("demo 1.2.0");
  await page.getByTestId("next-step").click();

  await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
  await answerClosed(page, "out-p5-08");
  await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
  await answerClosed(page, "mc-p5-08");
  await expect(page.getByText("Exercise 3 of 3")).toBeVisible();
  await solve(page, "ex-p5-08");
  // The check step solved in the browser: Pyodide runs tomllib, no server needed.
  await solve(page, "bug-p5-08");
});

test("a performance lesson: the slow code is not enough, the fast one passes the big hidden test", async ({ page }) => {
  test.setTimeout(240_000);
  await startAt(page, "p5-perf", "p5-m3-l2", "The right container");
  await page.getByTestId("next-step").click();

  await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
  await answerClosed(page, "out-p5-12");
  await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
  await answerClosed(page, "mc-p5-12");
  await expect(page.getByText("Exercise 3 of 3")).toBeVisible();

  // ex-p5-12 starts from a program that is right on the small tests and far too slow for the hidden one (server).
  const exercise = getItem("ex-p5-12");
  if (exercise?.kind !== "code_exercise") throw new Error("ex-p5-12 is not a code exercise");
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, lang, exercise.starter);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", /^(error|almost|not_yet)$/, {
    timeout: 60_000,
  });
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  await solve(page, "ex-p5-12");
});
