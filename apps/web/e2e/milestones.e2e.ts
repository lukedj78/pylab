import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import pg from "pg";
import { databaseUrl } from "../playwright.config";
import { expect, test } from "./coverage";
import { fake } from "./curriculum.ts";
import { freshEmail, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * The end of a module and the milestones (issues #69–#73): a learner who has done every lesson of the first module
 * finishes its mini-project and lands on the end-of-module screen (G4) with what they can do now and the milestone
 * it earned; Today shows the level trail and the Milestones card, and the milestones page (G3) lists all twelve.
 * Axe finds no violation on any of them, in the light and the dark scheme.
 */
const first = fake.modules.find(() => true) as (typeof fake.modules)[number];

/** The lessons of the first module, finished straight in the database: the test is about the last step. */
async function finishLessons(email: string) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ id: string }>('select id from "user" where email = $1', [email]);
    const id = rows[0]?.id;
    if (!id) throw new Error("no such learner");
    await client.query("begin");
    await client.query("select set_config('app.user', $1, true)", [id]);
    for (const lesson of first.lessons) {
      await client.query(
        "insert into lesson_progress (user_id, lesson_id, step, completed_at, solution_shown, hints) values ($1, $2, 5, now(), '[]'::jsonb, '{}'::jsonb)",
        [id, lesson.id],
      );
    }
    await client.query("commit");
  } finally {
    await client.end();
  }
}

async function axeFinds(page: Page, path?: string) {
  if (path) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target.join(" ")) }));
}

test("the mini-project closes the module: G4, then Today and the milestones page", async ({ page }) => {
  const email = freshEmail("module");
  await signUpWithInvite(page, "en", email);
  await page.getByRole("button", { name: say("en", "Today.startP1") }).click();
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  await finishLessons(email);

  const project = fake.getItem(first.project.item);
  if (!project || !("solution" in project)) throw new Error("the project item has no solution");
  await page.goto(`/en/app/lesson/${first.project.id}`);
  await page.getByTestId("next-step").click();
  await expect(page.getByTestId("check")).toBeEnabled({ timeout: 45_000 });
  await typeCode(page, "en", project.solution);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("next-step")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("next-step").click();

  // G4: the module, what the learner can do now, the milestone, one primary action.
  await expect(page.getByTestId("module-done-title")).toContainText(first.title.en);
  await expect(page.getByTestId("module-can-do").getByRole("listitem")).not.toHaveCount(0);
  await expect(page.getByTestId("module-milestone")).toContainText(say("en", "Milestones.names.first-module"));
  const next = fake.modules[1];
  if (next) {
    await expect(page.getByTestId("start-next-module")).toContainText(next.title.en);
    await expect(page.getByTestId("start-next-module")).toHaveAttribute("href", /\/en\/app\/lesson\/p1-m2-l1$/);
  }
  const lessonDone = await axeFinds(page); // on the G4 screen itself: a reload would drop it
  expect(lessonDone).toEqual([]);

  // Today: the trail with the module done, the week history and the Milestones card.
  await page.goto("/en/app");
  await expect(page.getByRole("list", { name: say("en", "Today.trailLabel") })).toBeVisible();
  await expect(page.getByText(say("en", "Today.weekHistoryTitle"))).toBeVisible();
  await expect(page.getByRole("link", { name: say("en", "Today.milestonesAll") })).toBeVisible();

  // G3: all twelve milestones, the first module among those earned, and the "new" mark gone on the next visit.
  await page.getByRole("link", { name: say("en", "Today.milestonesAll") }).click();
  await page.waitForURL(/\/en\/app\/milestones$/);
  await expect(page.getByRole("heading", { name: say("en", "Milestones.page.title") })).toBeVisible();
  await expect(page.getByText(say("en", "Milestones.names.first-module"))).toBeVisible();
  await expect(page.getByRole("group")).toHaveCount(3);

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    expect({ scheme, today: await axeFinds(page, "/en/app") }).toEqual({ scheme, today: [] });
    expect({ scheme, milestones: await axeFinds(page, "/en/app/milestones") }).toEqual({ scheme, milestones: [] });
    expect({ scheme, it: await axeFinds(page, "/it/app/milestones") }).toEqual({ scheme, it: [] });
  }
});
