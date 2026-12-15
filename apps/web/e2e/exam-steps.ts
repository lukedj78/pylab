import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import type { LearningPath } from "@pylab/contracts";
import { pathSteps } from "@pylab/paths";
import pg from "pg";
import { databaseUrl } from "../playwright.config";
import { fake } from "./curriculum.ts";
import { type Lang, typeCode } from "./invitee";

/** The steps a level exam e2e shares (exam.e2e.ts for P1, exam-p2.e2e.ts for P2, exam-p3.e2e.ts for P3). */

export async function sql<T>(query: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return (await client.query(query, values)).rows as T[];
  } finally {
    await client.end();
  }
}

/** Queries run as the learner, inside one transaction (RLS). */
export async function asLearner<T>(userId: string, queries: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('app.user', $1, true)", [userId]);
    const result = await queries(client);
    await client.query("commit");
    return result;
  } finally {
    await client.end();
  }
}

export async function userIdOf(email: string): Promise<string> {
  const [user] = await sql<{ id: string }>(`select id from "user" where email = $1`, [email]);
  if (!user) throw new Error("no user");
  return user.id;
}

/** Every step of a path marked done for this learner, as finishing the lessons would. */
export async function finishPath(userId: string, path: LearningPath) {
  await asLearner(userId, async (client) => {
    for (const step of pathSteps(fake, path)) {
      await client.query(
        `insert into lesson_progress (user_id, lesson_id, step, completed_at) values ($1, $2, 1, now())
         on conflict (user_id, lesson_id) do update set completed_at = now()`,
        [userId, step.id],
      );
    }
  });
}

/** A read of the learner's own rows (RLS); `$1` is the learner's id. */
export async function own<T>(userId: string, query: string): Promise<T[]> {
  return asLearner(userId, async (client) => (await client.query(query, [userId])).rows as T[]);
}

export async function axe(page: Page) {
  // The page fades in: read its colours once every animation has ended.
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

/** Picks the key of a closed item, or the option after it when `right` is false, and confirms. */
export async function answerClosed(page: Page, itemId: string, right = true) {
  const item = fake.getExamItem(itemId);
  if (!item || !("answer" in item)) throw new Error(itemId);
  await page
    .getByRole("radio")
    .nth(right ? item.answer : (item.answer + 1) % 4)
    .click();
  await page.getByTestId("exam-confirm").click();
}

/** Hands in a code item: the reference solution, or the code as it starts (starter, buggy program) when `right` is false. */
export async function handIn(page: Page, lang: Lang, itemId: string, right = true) {
  const item = fake.getExamItem(itemId);
  if (!item || !("solution" in item) || item.kind === "complete_line") throw new Error(itemId);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.title[lang]);
  if (right) await typeCode(page, lang, item.solution);
  await page.getByTestId("exam-submit").click();
}
