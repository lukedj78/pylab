import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { pathSteps } from "@pylab/paths";
import pg from "pg";
import { databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { fake } from "./curriculum.ts";
import { freshEmail, type Lang, say, signUpWithInvite } from "./invitee";

/**
 * The Path page (#21, boards D1, D1-empty, D2) on the desktop: before any path the empty state offers the test and
 * "Start from P1"; on P1→P2 with the first lesson done the page shows the modules, the current one open on today's
 * lesson and the exam locked; "Change path" asks first (D2), Cancel changes nothing, Confirm moves to P2→P3, and the
 * lesson done is still done on the way back. With every module done (#28) the exam card opens on D1 and on Today.
 * Axe on D1-empty, D1 and D2.
 */
const lang: Lang = "en";
const p1 = fake.modules.filter((module) => module.band === "P1");
const p2 = fake.modules.filter((module) => module.band === "P2");
/** The Path page counts the lessons of a module (its project is a step of its own). */
const stepsOf = (module: (typeof p1)[number]) => module.lessons.length;

async function sql<T>(query: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return (await client.query(query, values)).rows as T[];
  } finally {
    await client.end();
  }
}

/** Lessons marked done for this learner, as finishing them would (as the learner, for RLS). */
async function finishLessons(email: string, lessonIds: readonly string[]) {
  const [user] = await sql<{ id: string }>(`select id from "user" where email = $1`, [email]);
  if (!user) throw new Error("no user");
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('app.user', $1, true)", [user.id]);
    for (const id of lessonIds) {
      await client.query(
        `insert into lesson_progress (user_id, lesson_id, step, completed_at) values ($1, $2, 1, now())
         on conflict (user_id, lesson_id) do update set completed_at = now()`,
        [user.id, id],
      );
    }
    await client.query("commit");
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

test("the Path page shows the level, and changing path asks first and keeps the progress", async ({ page }) => {
  test.setTimeout(120_000);
  const email = freshEmail("path");
  await signUpWithInvite(page, lang, email);

  // D1-empty: no path before the test.
  await page.getByRole("link", { name: say(lang, "App.path") }).click();
  await page.waitForURL(/\/en\/app\/path$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(say(lang, "Path.emptyTitle"));
  await expect(page.getByTestId("path-empty")).toBeVisible();
  await expect(page.getByTestId("take-placement")).toBeVisible();
  await axe(page);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await page.waitForURL(/\/en\/app$/);
  await finishLessons(email, ["p1-m1-l1"]);

  // D1: the modules of P1, the first one in progress and open on its second lesson, the exam locked.
  await page.goto("/en/app/path");
  await expect(page.getByTestId("path-title")).toHaveText("P1 · Foundations");
  await expect(page.getByRole("link", { name: say(lang, "App.path") })).toHaveAttribute("aria-current", "page");
  const modules = page
    .getByTestId("track-map-wide")
    .locator("[data-testid=track-band][data-status=current]")
    .getByTestId("path-module");
  await expect(modules.first()).toHaveAttribute("data-status", "current");
  await expect(modules.first()).toContainText(`1/${stepsOf(p1[0] as (typeof p1)[number])} lessons`);
  await expect(modules.nth(1)).toHaveAttribute("data-status", "upcoming");
  const current = page
    .getByTestId("track-map-wide")
    .locator("[data-testid=track-band][data-status=current]")
    .locator("[data-testid=path-step][aria-current=step]");
  await expect(current).toContainText(say(lang, "Path.todayTag"));
  await expect(page.getByTestId("path-exam")).toHaveAttribute("data-state", "locked");
  // The exam is the last stop of the level's card, locked until the modules are done.
  await expect(page.getByTestId("track-map-wide").getByTestId("track-band-exam")).toHaveAttribute(
    "data-state",
    "locked",
  );
  await expect(page.getByTestId("path-exam-detail")).toHaveText(
    `Opens when you have finished the ${p1.length} modules`,
  );
  await expect(page.getByTestId("path-exam-readiness")).toHaveText(/^\d+\/\d+ objectives verified$/);
  await axe(page);

  // D2: Cancel changes nothing.
  await page.getByTestId("change-path").click();
  const dialog = page.getByTestId("change-path-dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("path-choice-P1_P2").getByRole("radio")).toBeChecked();
  // The fake curriculum writes P1 to P3: the paths above have no lessons yet (a path without lessons is disabled).
  await expect(page.getByTestId("path-choice-P4_P5").getByRole("radio")).toBeDisabled();
  await expect(page.getByTestId("path-choice-P5_TOP").getByRole("radio")).toBeDisabled();
  await axe(page);
  await page.getByTestId("path-choice-P2_P3").click();
  await page.getByRole("button", { name: say(lang, "Path.cancel") }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("path-title")).toHaveText("P1 · Foundations");

  // Confirm: the P2 path, with nothing of it done.
  await page.getByTestId("change-path").click();
  await page.getByTestId("path-choice-P2_P3").click();
  await page.getByTestId("change-path-confirm").click();
  await expect(page.getByTestId("change-path-dialog")).toBeHidden();
  await expect(page.getByTestId("path-title")).toHaveText("P2 · Basics");
  await expect(modules.first()).toContainText(`0/${stepsOf(p2[0] as (typeof p2)[number])} lessons`);

  // Back to P1: the lesson done is still done.
  await page.getByTestId("change-path").click();
  await page.getByTestId("path-choice-P1_P2").click();
  await page.getByTestId("change-path-confirm").click();
  await expect(page.getByTestId("path-title")).toHaveText("P1 · Foundations");
  await expect(modules.first()).toContainText(`1/${stepsOf(p1[0] as (typeof p1)[number])} lessons`);
  await expect(
    page
      .getByTestId("track-map-wide")
      .locator("[data-testid=track-band][data-status=current]")
      .getByTestId("path-step")
      .first(),
  ).toContainText(say(lang, "Path.stepStatus.done"));

  // Retaking the placement test (#18) starts from the Path page; on a path, B1 has no "Start from P1" to skip to.
  await page.getByTestId("path-retake").click();
  await page.waitForURL(/\/en\/app\/placement$/);
  await expect(page.getByTestId("placement-start")).toBeVisible();
  await expect(page.getByRole("button", { name: say(lang, "Placement.fromP1") })).toHaveCount(0);
});

test("with every module done the exam card opens, on the Path page and on Today", async ({ page }) => {
  test.setTimeout(120_000);
  const email = freshEmail("path-ready");
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await page.waitForURL(/\/en\/app$/);
  await finishLessons(
    email,
    pathSteps(fake, "P1_P2").map((step) => step.id),
  );

  // Today: the path is finished, the exam card is open and the whole path is a link away.
  await page.reload();
  await expect(page.getByTestId("today-exam-card")).toHaveAttribute("data-state", "ready");
  // The exam has one name: the band it closes, in the trail and on the card. No test taken, so no "estimate".
  await expect(page.getByText(/then the P1 exam/).first()).toBeVisible();
  await expect(page.getByTestId("today-exam-card")).toContainText("Exam P1");
  await expect(page.getByTestId("header-band")).toHaveText("P1");
  await page.getByTestId("today-see-path").click();
  await page.waitForURL(/\/en\/app\/path$/);

  // D1: every module done, the exam open. The lessons were finished without graded answers, so no objective is backed
  // by server-verified results yet (PRD Decisions 6).
  await expect(
    page
      .getByTestId("track-map-wide")
      .locator("[data-testid=track-band][data-status=current]")
      .locator("[data-testid=path-module][data-status=done]"),
  ).toHaveCount(p1.length);
  await expect(page.getByTestId("path-exam")).toHaveAttribute("data-state", "ready");
  await expect(page.getByTestId("path-exam-detail")).toHaveText(say(lang, "Path.examReady"));
  await expect(page.getByTestId("path-exam-readiness")).toHaveText(/^0\/\d+ objectives verified$/);
  // A done module opens again on its lessons.
  await page
    .getByTestId("track-map-wide")
    .locator("[data-testid=track-band][data-status=current]")
    .getByTestId("path-module-toggle")
    .first()
    .click();
  await expect(
    page
      .getByTestId("track-map-wide")
      .locator("[data-testid=track-band][data-status=current]")
      .getByTestId("path-step")
      .first(),
  ).toBeVisible();
  await axe(page);
  await page.getByTestId("path-exam-open").click();
  await page.waitForURL(/\/en\/app\/exam$/);
});
