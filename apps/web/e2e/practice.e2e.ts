import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { fake, lessonOf } from "./curriculum.ts";
import { freshEmail, say, signUpWithInvite, typeCode } from "./invitee";
import { signInWithCode } from "./outbox";

/**
 * The practice track (Sprint 2): Today starts the P1 path, the first lesson runs Python in the browser, closed answers
 * are checked on the server, a failing exercise gets three hints and, after a yes, the solution, and a Python error is
 * explained. The e2e server's model is a mock (e2e/mock-model.mjs; tutor.e2e.ts checks what it is asked).
 */
const first = lessonOf("p1-m1-l1");
if (!first) throw new Error("no first lesson");
const [closedFirst, , closedLast] = first.practice.map((id) => fake.getItem(id));
const bugItem = fake.getItem(first.check[0] ?? "");
if (!closedFirst || !("answer" in closedFirst)) throw new Error("the first exercise is not a closed item");
if (!closedLast || !("answer" in closedLast)) throw new Error("the last exercise is not a closed item");
if (!bugItem || !("solution" in bugItem)) throw new Error("the check is not a bug item");
const firstExercise = fake.getItem(first.practice[1] ?? "");
if (!firstExercise || !("solution" in firstExercise)) throw new Error("the second exercise is not a code item");
/** The first line of a reference solution: what the page shows of it, whatever the width. */
const firstLine = (solution: string) => solution.split("\n")[0] ?? "";

test.describe
  .serial("Today and the first lesson", () => {
    test("Today starts P1 and opens lesson 1, whose example runs in the browser", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app");
      // A fresh account has no path yet (C1 empty): the one action starts P1.
      await page.getByRole("button", { name: "Start from P1" }).click();
      await expect(page.getByRole("heading", { name: first.title.en })).toBeVisible();
      await expect(page.getByText("0 of 5 days")).toBeVisible();

      await page.getByTestId("continue-lesson").click();
      await page.waitForURL(/\/en\/app\/lesson\/p1-m1-l1$/);
      // Python starts in the browser (Pyodide from PyLab's own origin), then the example runs.
      const run = page.getByRole("button", { name: /^Run/ });
      await expect(run).toBeEnabled({ timeout: 45_000 });
      await run.click();
      await expect(page.getByTestId("output")).toContainText(first.discover.example.stdout);
      await page.getByTestId("next-step").click();
      await expect(page.getByText("Exercise 1 of 3")).toBeVisible();
    });

    test("a closed answer is checked on the server and lets the learner move on", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/lesson/p1-m1-l1");
      await page
        .getByRole("radio")
        .nth((closedFirst.answer + 1) % 4)
        .click();
      await page.getByTestId("check").click();
      await expect(page.getByTestId("closed-feedback")).toContainText("Not quite");
      await page.getByTestId("next-step").click();
      await expect(page.getByText("Exercise 2 of 3")).toBeVisible();
    });

    test("a failing exercise gets three hints, then the solution after the warning", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/lesson/p1-m1-l1");
      await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
      await page.getByRole("textbox", { name: "Code editor" }).click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type('print("Hello")');
      await page.getByTestId("check").click();
      await expect(page.getByTestId("verdict")).toContainText("Not yet");
      await expect(page.getByTestId("next-step")).toHaveCount(0);

      await page.getByTestId("tutor-toggle").click();
      const drawer = page.getByTestId("tutor-drawer");
      await expect(drawer).toBeVisible();
      for (const level of [1, 2, 3]) {
        await drawer.getByTestId("tutor-next-hint").click();
        await expect(drawer.getByTestId("tutor-hint")).toHaveCount(level);
      }
      await expect(drawer.getByTestId("tutor-hint").last()).toContainText("Hint 3 of 3");
      await drawer.getByTestId("tutor-show-solution").click();
      await expect(page.getByText("The exercise will not count as solved.")).toBeVisible();
      await page.getByTestId("tutor-confirm-solution").click();
      await expect(drawer.getByTestId("tutor-solution")).toContainText(firstLine(firstExercise.solution));
      await page.getByRole("button", { name: "Close the tutor" }).click();
      // Seen the solution: the learner can move on, and the exercise is not counted as solved.
      await expect(page.getByText("You saw the solution")).toBeVisible();
      await page.getByTestId("next-step").click();
      await expect(page.getByText("Exercise 3 of 3")).toBeVisible();
    });

    test("a Python error is shown in plain words and explained without a model", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/en/app/lesson/p1-m1-l1");
      await page.getByRole("radio").nth(closedLast.answer).click();
      await page.getByTestId("check").click();
      await expect(page.getByTestId("closed-feedback")).toContainText("Right!");
      await page.getByTestId("next-step").click();

      // The check: fix_bug starts with an unclosed string. Checking it as it is stops Python.
      await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
      await page.getByTestId("check").click();
      const error = page.getByTestId("error-panel");
      await expect(error).toContainText("line 1");
      // The folded message turns its chevron with it, and the traceback toggle changes its label and uses the tab's file name.
      const message = error.getByRole("button", { name: "Python's message" });
      await expect(message).toHaveAttribute("aria-expanded", "false");
      await message.click();
      await expect(message).toHaveAttribute("aria-expanded", "true");
      const raw = error.getByRole("button", { name: "Show the full traceback" });
      await raw.click();
      await expect(error.getByRole("button", { name: "Hide the traceback" })).toBeVisible();
      await expect(error).toContainText("exercise.py");
      await expect(error).not.toContainText("main.py");
      await error.getByTestId("explain-error").click();
      await expect(page.getByTestId("tutor-explain")).toBeVisible();
      await page.getByRole("button", { name: "Close the tutor" }).click();

      await page.getByRole("textbox", { name: "Code editor" }).click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type(bugItem.solution);
      await page.getByTestId("check").click();
      await expect(page.getByTestId("verdict")).toContainText("Solved");
      await page.getByTestId("next-step").click();

      await expect(page.getByTestId("lesson-done-title")).toContainText(": done");
      await expect(page).toHaveURL(/\/app\/lesson\/p1-m1-l1\/done/);
      await page.getByTestId("back-to-today").click();
      await expect(page.getByRole("heading", { name: fake.getLesson("p1-m1-l2")?.title.en })).toBeVisible();
    });
  });

test("an exercise that prints the answer without what it asks to use is not solved, and says what is missing", async ({
  page,
}) => {
  await signUpWithInvite(page, "en", freshEmail("requires"));
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  // Lesson 2 of the second module: its first exercise (ex-p1-05) asks for a for loop.
  const exercise = fake.getItem("ex-p1-05");
  if (!exercise || !("solution" in exercise) || !("requires" in exercise)) throw new Error("ex-p1-05 requires nothing");
  await page.goto("/en/app/lesson/p1-m2-l2");
  await expect(page.getByRole("button", { name: /^Run/ })).toBeEnabled({ timeout: 45_000 });
  await page.getByTestId("next-step").click();
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, "en", `print(${exercise.tests[0]?.stdout})`);
  await page.getByTestId("check").click();
  const verdict = page.getByTestId("verdict");
  await expect(verdict).toHaveAttribute("data-verdict", "missing");
  await expect(verdict).toContainText("The output is right, but the exercise asks you to use: a for loop.");
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  await typeCode(page, "en", exercise.solution);
  await page.getByTestId("check").click();
  await expect(verdict).toHaveAttribute("data-verdict", "passed");
});

test("green visible tests show at once, then the server confirms before the exercise counts as solved", async ({
  page,
}) => {
  await signUpWithInvite(page, "en", freshEmail("verifying"));
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  await page.goto("/en/app/lesson/p1-m1-l1");
  await page.getByTestId("next-step").click();
  await page.getByRole("radio").first().click();
  await page.getByTestId("check").click();
  await page.getByTestId("next-step").click();
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });

  const exercise = fake.getItem("ex-p1-01");
  if (!exercise || !("solution" in exercise)) throw new Error("ex-p1-01 is not a code item");
  await typeCode(page, "en", exercise.solution);

  // Slow the server's answer down: the preview must be on screen, but not as a result.
  await page.route("**/app/lesson/**", async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.continue();
  });
  await page.getByTestId("check").click();
  await expect(page.getByTestId("check-verifying")).toContainText("1 of 1 tests");
  await expect(page.getByTestId("tests")).toContainText("passed");
  await expect(page.getByTestId("verdict")).toHaveCount(0);
  await expect(page.getByTestId("next-step")).toHaveCount(0);

  await expect(page.getByTestId("verdict")).toHaveAttribute("data-verdict", "passed");
  await expect(page.getByTestId("check-verifying")).toHaveCount(0);
  await expect(page.getByTestId("next-step")).toBeVisible();
});
