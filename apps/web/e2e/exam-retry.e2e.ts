import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { pathSteps } from "@pylab/paths";
import pg from "pg";
import { databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { fake } from "./curriculum.ts";
import { freshEmail, type Lang, say, signUpWithInvite } from "./invitee";

/**
 * The exam not passed (#31, board E4) and the exam card's retry date (#28): a learner at the end of P1→P2 starts the
 * exam, and its answers are stored with two of the four exercises wrong (the run itself is exam.e2e.ts). The result
 * is E4: parts 1 and 3 kept, part 2 at 2 of 4 when 3 are needed, what to train, five sessions added, the retry date.
 * The Path page and Today show the path updated and the date; the first session opens a lesson on a missed objective.
 */
const lang: Lang = "en";

/** Queries as the learner (RLS). */
async function asLearner<T>(email: string, run: (client: pg.Client, userId: string) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const [user] = (await client.query(`select id from "user" where email = $1`, [email])).rows as { id: string }[];
    if (!user) throw new Error("no user");
    await client.query("begin");
    await client.query("select set_config('app.user', $1, true)", [user.id]);
    const result = await run(client, user.id);
    await client.query("commit");
    return result;
  } finally {
    await client.end();
  }
}

async function axe(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(
    results.violations.map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => `${node.html} ${node.any.map((check) => check.message).join(";")}`).join(" | ")}`,
    ),
  ).toEqual([]);
}

test("an exam not passed shows what to train, updates the path and dates the retry", async ({ page }) => {
  test.setTimeout(120_000);
  const email = freshEmail("exam-retry");
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await page.waitForURL(/\/en\/app$/);
  await asLearner(email, async (client, userId) => {
    for (const step of pathSteps(fake, "P1_P2")) {
      await client.query(
        `insert into lesson_progress (user_id, lesson_id, step, completed_at) values ($1, $2, 1, now())
         on conflict (user_id, lesson_id) do update set completed_at = now()`,
        [userId, step.id],
      );
    }
  });

  await page.goto("/en/app/exam");
  await page.getByTestId("exam-start").click();
  await page.waitForURL(/\/en\/app\/exam\/run$/);

  // Every answer stored as the run would store it: all right but the first two exercises.
  const missed = await asLearner(email, async (client, userId) => {
    const [attempt] = (
      await client.query("select id, version from exam_attempts where user_id = $1 and finished_at is null", [userId])
    ).rows as { id: string; version: number }[];
    const form = attempt && fake.examForm("P1", attempt.version);
    if (!attempt || !form) throw new Error("no attempt");
    const wrong = new Set(form.items.write_code.slice(0, 2));
    for (const skill of ["read_code", "concepts", "write_code", "debug"] as const) {
      for (const itemId of form.items[skill]) {
        await client.query(
          "insert into exam_responses (attempt_id, user_id, skill, item_id, correct) values ($1, $2, $3, $4, $5)",
          [attempt.id, userId, skill, itemId, !wrong.has(itemId)],
        );
      }
    }
    return [...wrong].map((id) => fake.getExamItem(id)?.objective);
  });

  // E4.
  await page.goto("/en/app/exam/result");
  await expect(page.getByTestId("exam-result-title")).toHaveText(say(lang, "ExamResult.almostTitle"));
  await expect(page.getByTestId("exam-result-lead")).toHaveText(
    "2 parts of 3 are passed and hold for 30 days. You only miss Writing code.",
  );
  await expect(page.getByTestId("exam-result-part-1")).toContainText("100%");
  await expect(page.getByTestId("exam-result-part-2")).toContainText("2 of 4 (3 needed)");
  await expect(page.getByTestId("exam-result-part-3")).toContainText("2 of 2");
  await expect(page.getByTestId("exam-train-objective")).toHaveCount(new Set(missed).size);
  await expect(page.getByTestId("exam-train")).toContainText("I added 5 sessions on these objectives to your path.");
  await expect(page.getByTestId("exam-retry")).toContainText(/You can try again from \w+ \d+, after 5 more sessions\./);
  await axe(page);

  // The Path page: the training added before the exam, which shows the retry date.
  await page.goto("/en/app/path");
  await expect(page.getByTestId("path-training-session")).toHaveCount(5);
  await expect(page.getByTestId("path-training-session").first()).toHaveAttribute("data-status", "current");
  await expect(page.getByTestId("path-exam")).toHaveAttribute("data-state", "retry");
  await expect(page.getByTestId("path-exam-detail")).toContainText(/You can try again from \w+ \d+/);
  await axe(page);

  // Today: the next session is the primary action; it opens a lesson on a missed objective.
  await page.goto("/en/app");
  await expect(page.getByTestId("today-exam-card")).toHaveAttribute("data-state", "retry");
  await page.getByTestId("today-training").click();
  await page.waitForURL(/\/en\/app\/lesson\/p1-/);
  const lessonId = new URL(page.url()).pathname.split("/").at(-1);
  const step = pathSteps(fake, "P1_P2").find((entry) => entry.id === lessonId);
  expect(step?.objectives.some((objective) => missed.includes(objective))).toBe(true);
});
