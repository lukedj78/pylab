import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./coverage";
import { freshEmail, type Lang, say, signUpWithInvite } from "./invitee";

/**
 * The placement test (#16, boards B1–B3) taken by an invited learner, on a phone (390 px, English) and in Italian:
 * from Today's first-access state to B1, a few answers, a pause and a resume on the same question, Run in the browser
 * on a code item, Hand in on the server, to the end of the test and its result (B4), then the path on Today.
 */
const langOf = (project: string): Lang => (project === "italian" ? "it" : "en");

const count = async (page: Page) => {
  const text = (await page.getByTestId("placement-count").textContent()) ?? "";
  return Number(text.split("/")[0]);
};

test("an invited learner takes the placement test, pauses, resumes and finishes it", async ({ page }, info) => {
  test.setTimeout(300_000);
  const lang = langOf(info.project.name);
  await signUpWithInvite(page, lang, freshEmail(`placement-${info.project.name}`));

  // C1 empty: the placement test is the primary action.
  await page.getByTestId("take-placement").click();
  await page.waitForURL(new RegExp(`/${lang}/app/placement$`));
  await expect(page.getByRole("heading", { level: 1, name: say(lang, "Placement.title") })).toBeVisible();
  await page.getByTestId("placement-start").click();
  await page.waitForURL(new RegExp(`/${lang}/app/placement/run$`));

  // B2: the first section is concepts, closed items. "I don't know" moves on without guessing.
  await expect(page.getByTestId("placement-count")).toHaveText(/^1\//);
  await page.getByTestId("placement-dont-know").click();
  await expect(page.getByTestId("placement-count")).toHaveText(/^2\//);
  await page.getByRole("radio").first().click();
  await page.getByTestId("placement-confirm").click();
  await expect(page.getByTestId("placement-count")).toHaveText(/^3\//);
  const prompt = await page.getByRole("heading", { level: 1 }).textContent();

  // Pause, then resume on the same question.
  await page.getByTestId("placement-pause").click();
  await page.waitForURL(new RegExp(`/${lang}/app/placement$`));
  await expect(page.getByTestId("placement-resume-note")).toBeVisible();
  await expect(page.getByTestId("placement-start")).toHaveText(say(lang, "Placement.resume"));
  await page.getByTestId("placement-start").click();
  await page.waitForURL(new RegExp(`/${lang}/app/placement/run$`));
  await expect(page.getByTestId("placement-count")).toHaveText(/^3\//);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(prompt ?? "");

  // Closed items until the first code item (the debug section).
  for (let step = 0; step < 30; step++) {
    if ((await page.getByTestId("placement-submit").count()) > 0) break;
    const before = await count(page);
    await page.getByTestId("placement-dont-know").click();
    await expect.poll(() => count(page).catch(() => before)).toBeGreaterThan(before);
  }

  // B3: Run tries the code in the browser; the tests stay hidden; Hand in goes to the server.
  await expect(page.getByTestId("placement-hidden-tests")).toBeVisible({ timeout: 45_000 });
  const run = page.getByTestId("placement-run");
  await expect(run).toBeEnabled({ timeout: 45_000 });
  await run.click();
  await expect(page.getByTestId("placement-output")).toBeVisible();

  // To the end: hand code in as it is, skip closed items. The finished test shows its result (B4).
  for (let step = 0; step < 60; step++) {
    if (/\/result$/.test(new URL(page.url()).pathname)) break;
    const submit = page.getByTestId("placement-submit");
    const dontKnow = page.getByTestId("placement-dont-know");
    await expect(submit.or(dontKnow)).toBeVisible({ timeout: 30_000 });
    const before = await count(page);
    await ((await submit.count()) > 0 ? submit : dontKnow).click();
    await expect
      .poll(async () => (/\/result$/.test(new URL(page.url()).pathname) ? Number.POSITIVE_INFINITY : count(page)), {
        timeout: 30_000,
      })
      .toBeGreaterThan(before);
  }
  await page.waitForURL(new RegExp(`/${lang}/app/placement/result$`));

  // B4: every answer wrong is P1, said as an estimate, with the four skills and the tutor's note.
  await expect(page.getByTestId("placement-band")).toContainText("P1");
  await expect(page.getByText(say(lang, "PlacementResult.eyebrow"), { exact: true })).toBeVisible();
  for (const skill of ["read_code", "write_code", "debug", "concepts"]) {
    await expect(page.getByTestId(`placement-skill-${skill}`)).toContainText("P1");
  }
  await expect(page.getByTestId("placement-tutor-note")).toBeVisible();
  await expect(page.getByText(say(lang, "App.bandEstimate").replace("{band}", "P1"), { exact: true })).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);

  // Today without a path offers the result again, not a new test; then the path starts.
  await page.goto(`/${lang}/app`);
  await page.getByTestId("see-placement").click();
  await page.waitForURL(new RegExp(`/${lang}/app/placement/result$`));
  await page.getByTestId("placement-start-path").click();
  await page.waitForURL(new RegExp(`/${lang}/app$`));
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
});
