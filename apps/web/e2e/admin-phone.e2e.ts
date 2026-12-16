import AxeBuilder from "@axe-core/playwright";
import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { signInWithCode } from "./outbox";

/** I3 and I4 on a phone (390 px): the rows are cards with a label and a value per line (boards I3-phone, I4-phone). */
test("the item bank lists its rows as cards on a phone", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/items?q=ex-p1-01");
  const card = page.getByTestId("admin-item-card").first();
  await expect(card).toBeVisible();
  await expect(page.getByTestId("admin-items")).toBeHidden();
  await expect(card).toContainText("Id");
  await expect(card).toContainText("Level");
  // The id stays on one line.
  const id = card.locator("dd").first();
  const box = await id.boundingBox();
  const lineHeight = await id.evaluate((el) => Number.parseFloat(getComputedStyle(el).lineHeight));
  expect(box?.height).toBeLessThanOrEqual(lineHeight + 1);
});

test("on a phone the list comes first and the exercise's card follows, without axe violations", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/items?q=ex-p1-01&item=ex-p1-01");
  const card = page.getByTestId("admin-item-card").first();
  const console = page.getByTestId("test-console");
  await expect(card).toBeVisible();
  await expect(console).toBeVisible();
  const list = await card.boundingBox();
  const detail = await console.boundingBox();
  expect(list && detail && list.y < detail.y).toBe(true);
  await expect(page.getByTestId("reference-solution")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("the AI spend page lists the functions as cards on a phone", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/spend");
  await expect(page.getByTestId("spend-empty").or(page.getByTestId("spend-month"))).toBeVisible();
  if (await page.getByTestId("spend-month").isVisible()) {
    await expect(page.getByTestId("spend-functions")).toBeHidden();
    const card = page.getByTestId("spend-function-card").first();
    await expect(card).toContainText("Model");
    await expect(card).toContainText(/(Haiku|Sonnet|Opus|Fable)/);
  }
});

test("the invites list is cards with Copy link and Revoke on a phone", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/invites");
  await expect(page.getByTestId("invites")).toBeHidden();
  await page.getByLabel("Email").fill(`phone-${Date.now()}@e2e.test`);
  await page.getByRole("button", { name: "Create invite" }).click();
  await expect(page.getByTestId("invite-link")).toBeVisible();
  await page.reload();
  const card = page.getByTestId("invite-card").first();
  await expect(card).toContainText("pending");
  await expect(card.getByTestId("invite-copy")).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await card.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByTestId("invite-card").first()).toContainText("revoked");
});

test("the Overview fits a phone: no sideways scroll, charts one under the other", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/admin/overview");
  await expect(page.getByTestId("overview-todo")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
