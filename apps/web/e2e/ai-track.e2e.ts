import type { Page } from "@playwright/test";
import { expect, test } from "./coverage";
import { fake } from "./curriculum.ts";
import { asLearner, axe, sql, userIdOf } from "./exam-steps";
import { freshEmail, type Lang, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * Percorso's two-track map (#14, boards N1 and N2), on a computer and on a phone: a learner on P2 sees the Python line
 * with P2 in progress and the "Python for AI" branch closed, its modules locked and what is missing to open it; a
 * learner who passed the P3 exam sees the branch open, A1 to start, and opens its current lesson from the map.
 */
const lang: Lang = "en";
const a1 = fake.aiModules[0];
const p3Modules = fake.modules.filter((module) => module.band === "P3").length;

/** A new learner moved to a path (and an earned band), as a placement or an exam would leave them, on Percorso. */
async function learnerOn(page: Page, who: string, profile: { path: string; earned: string | null; overall: string }) {
  const email = freshEmail(who);
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  const userId = await userIdOf(email);
  const moved = await asLearner(userId, (client) =>
    client.query("update user_profiles set current_path = $2, earned_band = $3, overall_band = $4 where user_id = $1", [
      userId,
      profile.path,
      profile.earned,
      profile.overall,
    ]),
  );
  expect(moved.rowCount).toBe(1);
  await page.goto("/en/app/path");
  return userId;
}

/** When the learner's AI branch was opened (its first lesson on screen), or null. */
async function aiOpenedAt(userId: string): Promise<Date | null> {
  const { rows } = await asLearner(userId, (client) =>
    client.query("select opened_at from track_progress where user_id = $1 and track = 'ai'", [userId]),
  );
  return rows[0]?.opened_at ?? null;
}

test("a learner on P2 sees the AI branch closed, with what is missing to open it", async ({ page }) => {
  test.setTimeout(120_000);
  if (!a1) throw new Error("no AI module in the fake curriculum");
  await learnerOn(page, "track-closed", { path: "P2_P3", earned: null, overall: "P2" });

  const wide = page.getByTestId("track-map-wide");
  await expect(page.getByTestId("track-map")).toHaveAttribute("data-state", "closed");
  await expect(wide.locator("[data-testid=track-band][data-band=P2]")).toHaveAttribute("data-status", "current");
  await expect(wide.locator("[data-testid=track-band][data-band=P1]")).toHaveAttribute("data-status", "done");
  await expect(wide.locator("[data-testid=track-band][data-band=P3]")).toContainText(say(lang, "Path.track.fork"));
  await expect(wide.getByTestId("track-ai")).toHaveAttribute("data-state", "closed");
  await expect(wide.getByTestId("track-to-open")).toHaveText(
    `To open it: finish P3 0 of ${p3Modules} modules and pass the P3 exam.`,
  );
  // Locked, in words: the module's name says so, and nothing on the branch is a link.
  await expect(wide.getByRole("article", { name: `A1 ${a1.title.en}, locked` })).toBeVisible();
  await expect(wide.locator("a[data-testid=track-module]")).toHaveCount(0);
  await expect(wide.getByTestId("track-exam")).toContainText("after A4");
  // The Python part of the page is as before.
  await expect(page.getByTestId("path-title")).toHaveText("P2 · Basics");
  await expect(
    page
      .getByTestId("track-map-wide")
      .locator("[data-testid=track-band][data-status=current]")
      .getByTestId("path-module")
      .first(),
  ).toHaveAttribute("data-status", "current");
  await axe(page);

  // The phone: one column, the same map.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(wide).toBeHidden();
  const narrow = page.getByTestId("track-map-narrow");
  await expect(narrow.getByTestId("track-ai")).toHaveAttribute("data-state", "closed");
  await expect(narrow.getByRole("article", { name: `A1 ${a1.title.en}, locked` })).toBeVisible();
  await axe(page);
});

test("after the P3 exam the branch is open and its current lesson opens from the map", async ({ page }) => {
  test.setTimeout(120_000);
  if (!a1) throw new Error("no AI module in the fake curriculum");
  const first = a1.lessons[0];
  if (!first) throw new Error("A1 has no lesson");
  await learnerOn(page, "track-open", { path: "P3_P4", earned: "P4", overall: "P4" });

  const wide = page.getByTestId("track-map-wide");
  await expect(page.getByTestId("track-map")).toHaveAttribute("data-state", "open");
  await expect(wide.getByTestId("track-ai")).toHaveAttribute("data-state", "open");
  await expect(wide.locator("[data-testid=track-band][data-band=P3]")).toHaveAttribute("data-status", "done");
  // P4 has no lessons yet in the fake curriculum: the path stays on P3, and P4 is the level now.
  await expect(wide.locator("[data-testid=track-band][data-band=P4]")).toHaveAttribute("data-status", "current");
  await expect(wide.getByTestId("track-to-open")).toHaveCount(0);
  // A2–A4 come after A1 (not links yet); A5 has no lesson in the fake curriculum: in preparation. A5 is optional.
  await expect(wide.locator("[data-testid=track-module][data-status=upcoming]")).toHaveCount(3);
  await expect(wide.locator("[data-testid=track-module][data-status=preparing]")).toHaveCount(
    fake.aiModules.filter((module) => module.lessons.length === 0).length,
  );
  await expect(wide.locator("[data-module=a5]")).toContainText("optional");
  await axe(page);

  // A1, to start: a link to its first lesson, named with its state.
  const current = wide.getByRole("link", { name: `A1 ${a1.title.en}, to start` });
  await expect(current).toHaveAttribute("aria-current", "step");
  await current.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(new RegExp(`/en/app/lesson/${first.id}$`));

  // The phone shows the branch open too.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/app/path");
  const narrow = page.getByTestId("track-map-narrow");
  await expect(narrow.getByTestId("track-ai")).toHaveAttribute("data-state", "open");
  await expect(narrow.getByRole("link", { name: new RegExp(`^A1 ${a1.title.en}, `) })).toBeVisible();
  await axe(page);
});

test("a learner past P3 does an A2 lesson, where the model is simulated", async ({ page }) => {
  test.setTimeout(180_000);
  const lesson = fake.aiModules[1]?.lessons[0];
  if (!lesson) throw new Error("no A2 lesson in the fake curriculum");
  const userId = await learnerOn(page, "ai-a2-lesson", { path: "P3_P4", earned: "P4", overall: "P4" });
  await page.goto(`/en/app/lesson/${lesson.id}`);

  // The example calls pylab_ai: the answer is the recorded one, and it runs in the browser.
  const run = page.getByRole("button", { name: new RegExp(`^${say(lang, "Lesson.run")}`) });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText(lesson.discover.example.stdout);
  await page.getByTestId("next-step").click();
  for (const id of [...lesson.practice, ...lesson.check]) {
    const item = fake.getItem(id);
    if (!item) throw new Error(`no item ${id}`);
    if ("answer" in item) {
      await page.getByRole("radio").nth(item.answer).click();
      await page.getByTestId("check").click();
      await expect(page.getByTestId("closed-feedback")).toBeVisible();
    } else if ("solution" in item) {
      // The learner's code asks the simulated model, hidden test included: no network, the same answer every time.
      await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
      await typeCode(page, lang, item.solution);
      await page.getByTestId("check").click();
      await expect(page.getByTestId("next-step")).toBeVisible({ timeout: 20_000 });
    }
    await page.getByTestId("next-step").click();
  }
  await expect(page).toHaveURL(new RegExp(`/app/lesson/${lesson.id}/done`));
  const done = await asLearner(userId, (client) =>
    client.query("select completed_at from lesson_progress where user_id = $1 and lesson_id = $2", [userId, lesson.id]),
  );
  expect(done.rows[0]?.completed_at).toBeTruthy();
});

test("with the branch closed Today has no AI card", async ({ page }) => {
  await learnerOn(page, "today-closed", { path: "P2_P3", earned: null, overall: "P2" });
  await page.goto("/en/app");
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  await expect(page.getByTestId("today-ai")).toHaveCount(0);
});

test("once the branch is open, Today keeps one primary action and leads back to the AI lesson", async ({ page }) => {
  test.setTimeout(120_000);
  if (!a1) throw new Error("no AI module in the fake curriculum");
  const first = a1.lessons[0];
  if (!first) throw new Error("A1 has no lesson");

  // After the P3 exam: the card under "Continue the lesson", inviting to start A1, with a secondary button.
  const userId = await learnerOn(page, "today-open", { path: "P3_P4", earned: "P4", overall: "P4" });
  await page.goto("/en/app");
  const card = page.getByTestId("today-ai");
  await expect(card).toHaveAttribute("data-started", "false");
  await expect(card).toContainText("Python for AI · branch from P3 · A1");
  await expect(card).toContainText(`${a1.title.en} · lesson 1 of ${a1.plan.lessons.length + 1}`);
  await expect(page.getByTestId("today-ai-continue")).toHaveText("Start with data (A1)");
  await expect(page.getByTestId("today-ai-continue")).toHaveAttribute("data-variant", "secondary");
  await expect(page.locator("main [data-variant=brand]")).toHaveCount(1);
  await expect(page.locator("main [data-variant=brand]")).toHaveAttribute("data-testid", "continue-lesson");
  await axe(page);

  // It opens the AI lesson; back on Today the card continues the branch.
  await page.getByTestId("today-ai-continue").click();
  await page.waitForURL(new RegExp(`/en/app/lesson/${first.id}$`));
  await expect.poll(() => aiOpenedAt(userId)).not.toBeNull();
  await page.goto("/en/app");
  await expect(card).toHaveAttribute("data-started", "true");
  await expect(page.getByTestId("today-ai-continue")).toHaveText("Continue AI");

  // The phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("today-ai-continue")).toBeVisible();
  await axe(page);
});

test("the opening screen says the cap the admin set, and staying on Python leads back to Today", async ({ page }) => {
  test.setTimeout(120_000);
  if (!a1) throw new Error("no AI module in the fake curriculum");
  await learnerOn(page, "ai-opening", { path: "P3_P4", earned: "P4", overall: "P4" });
  await sql(
    `insert into app_settings (key, value) values ('ai_project_cap_eur', '2.5'::jsonb)
     on conflict (key) do update set value = excluded.value`,
  );
  try {
    await page.goto("/en/app/ai");
    await expect(page.getByTestId("ai-opening-how3")).toContainText("a spending cap of €2.50 per attempt");
    await expect(page.getByTestId("ai-opening-modules").getByRole("listitem")).toHaveCount(fake.aiModules.length);
    await expect(page.getByTestId("ai-opening-modules")).toContainText("optional");
    await expect(page.locator("main [data-variant=brand]")).toHaveCount(1);
    await page.getByTestId("ai-opening-stay").click();
    await page.waitForURL(/\/en\/app$/);
    // The branch stays on Percorso.
    await page.goto("/en/app/path");
    await expect(page.getByTestId("track-map")).toHaveAttribute("data-state", "open");

    // The phone, with reduced motion: the branch is there, not drawn in.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/app/ai");
    await expect(page.getByTestId("ai-opening-graph")).toBeVisible();
    const animation = await page
      .getByTestId("ai-opening-graph")
      .locator("[data-slot=track-branch]")
      .evaluate((path) => getComputedStyle(path).animationName);
    expect(animation).toBe("none");
    await axe(page);
  } finally {
    // Back to the default (the application role may not delete a setting).
    await sql("update app_settings set value = '1'::jsonb where key = 'ai_project_cap_eur'");
  }
});

test("a learner with the branch closed is sent from the opening screen to Percorso", async ({ page }) => {
  await learnerOn(page, "ai-opening-closed", { path: "P2_P3", earned: null, overall: "P2" });
  await page.goto("/en/app/ai");
  await page.waitForURL(/\/en\/app\/path$/);
});

test("a learner past P3 does the first AI lesson and Percorso moves on to the next", async ({ page }) => {
  test.setTimeout(180_000);
  if (!a1) throw new Error("no AI module in the fake curriculum");
  const [first, second] = a1.lessons;
  if (!first || !second) throw new Error("A1 needs two lessons");
  const userId = await learnerOn(page, "ai-lesson", { path: "P3_P4", earned: "P4", overall: "P4" });
  await page.goto(`/en/app/lesson/${first.id}`);

  // The concept: its example runs in the browser, like a Python lesson.
  const run = page.getByRole("button", { name: new RegExp(`^${say(lang, "Lesson.run")}`) });
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("output")).toContainText(first.discover.example.stdout);
  await page.getByTestId("next-step").click();
  for (const id of [...first.practice, ...first.check]) {
    const item = fake.getItem(id);
    if (!item) throw new Error(`no item ${id}`);
    if ("answer" in item) {
      await page.getByRole("radio").nth(item.answer).click();
      await page.getByTestId("check").click();
      await expect(page.getByTestId("closed-feedback")).toBeVisible();
    } else if ("solution" in item) {
      await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
      await typeCode(page, lang, item.solution);
      await page.getByTestId("check").click();
      await expect(page.getByTestId("next-step")).toBeVisible({ timeout: 10_000 });
    }
    await page.getByTestId("next-step").click();
  }

  // The end of the lesson, then Percorso: A1 in progress on its second lesson, which opens from the map.
  await expect(page).toHaveURL(new RegExp(`/app/lesson/${first.id}/done`));
  await expect(page.getByTestId("lesson-done-title")).toContainText(first.title.en);
  // The first completion is stored: the moment `ai_lesson_completed` fires (#21; the event and its properties are
  // checked in packages/services/test/ai-track.test.ts, since the browser cannot read the server's log).
  const done = await asLearner(userId, (client) =>
    client.query("select completed_at from lesson_progress where user_id = $1 and lesson_id = $2", [userId, first.id]),
  );
  expect(done.rows[0]?.completed_at).toBeTruthy();
  await page.goto("/en/app/path");
  const of = a1.plan.lessons.length + 1;
  const current = page
    .getByTestId("track-map-wide")
    .getByRole("link", { name: `A1 ${a1.title.en}, in progress, lesson 2 of ${of}` });
  await expect(current).toBeVisible();
  await expect(current).toHaveAttribute("href", new RegExp(`/app/lesson/${second.id}$`));
});

test("looking at Percorso, Today and the opening screen opens nothing: the branch opens with its first lesson", async ({
  page,
}) => {
  test.setTimeout(120_000);
  if (!a1) throw new Error("no AI module in the fake curriculum");
  const first = a1.lessons[0];
  if (!first) throw new Error("A1 has no lesson");
  const userId = await learnerOn(page, "ai-prefetch", { path: "P3_P4", earned: "P4", overall: "P4" });

  // Each page links to A1's first lesson, which the browser prefetches: the learner opened nothing yet.
  for (const url of ["/en/app/path", "/en/app", "/en/app/ai", "/en/app"]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  }
  expect(await aiOpenedAt(userId)).toBeNull();
  await expect(page.getByTestId("today-ai")).toHaveAttribute("data-started", "false");
  await expect(page.getByTestId("today-ai-continue")).toHaveText("Start with data (A1)");

  // The lesson on screen opens it.
  await page.getByTestId("today-ai-continue").click();
  await page.waitForURL(new RegExp(`/en/app/lesson/${first.id}$`));
  await expect.poll(() => aiOpenedAt(userId)).not.toBeNull();
});
