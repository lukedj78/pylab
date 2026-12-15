import type { Page } from "@playwright/test";
import { expect, test } from "./coverage";
import { fake, lessonOf } from "./curriculum.ts";
import { freshEmail, type Lang, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * A whole lesson done by an invited learner who is not an admin (#54): sign-up with an invite, Today, lesson 1 from
 * the concept to the last check, back on Today with lesson 2 next. Runs in the "phone" project (390 px, English) and
 * the "italian" one (desktop, Italian): the flow must hold on a phone and in Italian, not only on a desktop in English.
 */
const langOf = (project: string): Lang => (project === "italian" ? "it" : "en");

function itemOf(id: string) {
  const item = fake.getItem(id);
  if (!item) throw new Error(`no item ${id}`);
  return item;
}

async function answerClosed(page: Page, id: string) {
  const item = itemOf(id);
  if (!("answer" in item)) throw new Error(`${id} is not closed`);
  await page.getByRole("radio").nth(item.answer).click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("closed-feedback")).toBeVisible();
  await page.getByTestId("next-step").click();
}

async function solveCode(page: Page, lang: Lang, id: string, timeout = 5_000) {
  const item = itemOf(id);
  if (!("solution" in item)) throw new Error(`${id} is not a code item`);
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, lang, item.solution);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("next-step")).toBeVisible({ timeout });
  await page.getByTestId("next-step").click();
}

const exercises = lessonOf("p1-m1-l1").practice.length + lessonOf("p1-m1-l1").check.length;

test("an invited learner does lesson 1 from start to end", async ({ page }, info) => {
  const lang = langOf(info.project.name);
  await signUpWithInvite(page, lang, freshEmail(`learner-${info.project.name}`));
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await page.getByTestId("continue-lesson").click();
  await page.waitForURL(new RegExp(`/${lang}/app/lesson/p1-m1-l1$`));

  // The concept: its example runs in the browser.
  const run = page.getByRole("button", { name: new RegExp(`^${say(lang, "Lesson.run")}`) });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText(lessonOf("p1-m1-l1").discover.example.stdout);
  await page.getByTestId("next-step").click();

  await answerClosed(page, "out-p1-01");
  await solveCode(page, lang, "ex-p1-01");
  await answerClosed(page, "mc-p1-01");
  await solveCode(page, lang, "bug-p1-01");

  // The end of the lesson (C5): its own page, with the one thing to remember, the numbers, the module and the week.
  await expect(page.getByTestId("lesson-done-title")).toContainText(lessonOf("p1-m1-l1").title[lang]);
  await expect(page).toHaveURL(/\/app\/lesson\/p1-m1-l1\/done/);
  await expect(page.getByTestId("lesson-done-remember")).toContainText(lessonOf("p1-m1-l1").remember[lang]);
  await expect(page.getByTestId("lesson-done-stats")).toContainText(`${exercises}/${exercises}`);
  await expect(page.getByTestId("lesson-done-module")).toBeVisible();
  await expect(page.getByTestId("lesson-done-week")).toBeVisible();
  // Opened again, it is the same page and counts nothing twice.
  await page.reload();
  await expect(page.getByTestId("lesson-done-title")).toBeVisible();
  await page.getByTestId("back-to-today").click();
  await expect(page.getByRole("heading", { name: fake.getLesson("p1-m1-l2")?.title[lang] })).toBeVisible();
});
