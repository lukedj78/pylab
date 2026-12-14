import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { getItem, getLesson } from "@pylab/curriculum";
import pg from "pg";
import { databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite } from "./invitee";

/**
 * The review (issue #26, boards C6, C6-empty): before any finished lesson there is nothing to review; two lessons
 * finished two days ago make two cards, due now, and Today's "Continue the lesson" goes through them first. The review shows them one at a time, grades each answer on the server
 * and brings back the lesson's "remember" line; at the end it goes on with the lesson. Then nothing is due today, and
 * the empty state says when the next cards come. Axe finds no violation on the card, the end and the empty state.
 */
const LESSONS = ["p1-m1-l1", "p1-m1-l2"] as const;

/** Lessons finished straight in the database, two days ago: their cards are due. */
async function finishLessonsTwoDaysAgo(email: string) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ id: string }>('select id from "user" where email = $1', [email]);
    const id = rows[0]?.id;
    if (!id) throw new Error("no such learner");
    await client.query("begin");
    await client.query("select set_config('app.user', $1, true)", [id]);
    for (const lesson of LESSONS) {
      await client.query(
        "insert into lesson_progress (user_id, lesson_id, step, completed_at, solution_shown, hints) values ($1, $2, 5, now() - interval '2 days', '[]'::jsonb, '{}'::jsonb)",
        [id, lesson],
      );
    }
    await client.query("commit");
  } finally {
    await client.end();
  }
}

/** The predict-the-output item each card asks first, and its right option. */
function closed(itemId: string) {
  const item = getItem(itemId);
  if (item?.kind !== "predict_output") throw new Error(`${itemId} is not a predict-the-output item`);
  return { right: item.options[item.answer], wrong: item.options[(item.answer + 1) % 4] };
}

async function axeFinds(page: Page) {
  // The kit's entrance animations fade text in: measured mid-fade, the contrast would be wrong.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target.join(" ")) }));
}

test("the review: nothing yet, two due cards one at a time, then nothing due today", async ({ page }) => {
  const email = freshEmail("review");
  await signUpWithInvite(page, "en", email);
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  await expect(page.getByTestId("continue-lesson")).toBeVisible();

  // Before any finished lesson: the empty state, from the header's Review link.
  await page
    .getByRole("navigation")
    .getByRole("link", { name: say("en", "App.review") })
    .click();
  await expect(page).toHaveURL(/\/en\/app\/review$/);
  await expect(page.getByRole("link", { name: say("en", "App.review") })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("review-empty")).toContainText(say("en", "Review.noCardsTitle"));

  await finishLessonsTwoDaysAgo(email);
  // Today: the session opens with the review of the two due cards.
  await page.goto("/en/app");
  await expect(page.getByText("First 2 quick review cards")).toBeVisible();
  await page.getByTestId("continue-lesson").click();
  await expect(page).toHaveURL(/\/en\/app\/review$/);

  // Card 1 of 2: the first lesson's item, answered right.
  const card = page.getByTestId("review-card");
  await expect(page.getByTestId("review-position")).toHaveText("1/2");
  await expect(card).toContainText(getLesson("p1-m1-l1")?.title.en ?? "");
  expect(await axeFinds(page)).toEqual([]);
  const first = closed("out-p1-01");
  await card.getByText(first.right as string, { exact: true }).click();
  await page.getByTestId("review-check").click();
  await expect(page.getByTestId("closed-feedback")).toContainText(say("en", "Lesson.right"));
  await expect(page.getByTestId("review-remember")).toContainText(getLesson("p1-m1-l1")?.remember.en ?? "");
  await page.getByTestId("review-next").click();

  // Card 2 of 2: the second lesson's item, answered wrong.
  await expect(page.getByTestId("review-position")).toHaveText("2/2");
  const second = closed("out-p1-02");
  await card.getByText(second.wrong as string, { exact: true }).click();
  await page.getByTestId("review-check").click();
  await expect(page.getByTestId("closed-feedback")).toContainText(say("en", "Lesson.notQuite"));
  await page.getByTestId("review-next").click();

  // The end: how many were remembered, and the way on is the next lesson.
  await expect(page.getByTestId("review-done")).toContainText("Remembered 1 of 2");
  await expect(page.getByTestId("review-continue")).toHaveAttribute("href", /\/en\/app\/lesson\/p1-m1-l3$/);
  expect(await axeFinds(page)).toEqual([]);

  // Nothing due any more today: C6-empty with the next cards to come.
  await page.goto("/en/app/review");
  await expect(page.getByTestId("review-empty")).toContainText(say("en", "Review.emptyTitle"));
  await expect(page.getByTestId("review-empty")).toContainText(/The next cards? arrives? /);
  expect(await axeFinds(page)).toEqual([]);

  // Nothing due: Today's button goes straight to the lesson again.
  await page.goto("/en/app");
  await expect(page.getByTestId("continue-lesson")).toHaveAttribute("href", /\/en\/app\/lesson\/p1-m1-l3$/);
});
