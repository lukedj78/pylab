import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { signInWithCode } from "./outbox";

/**
 * WCAG 2.1 AA on the main pages, in the light and the dark scheme (issue #54, the criterion of #9): axe finds no
 * violation. Dark follows the system (app/[locale]/layout.tsx), so the scheme is emulated.
 */
const PUBLIC = ["/it", "/en", "/it/sign-in", "/en/sign-in", "/it/invite"];
const SIGNED_IN = [
  "/it/app",
  "/en/app",
  "/it/app/lesson/p1-m1-l1",
  "/en/app/lesson/p1-m1-l1",
  "/it/app/admin/users",
  "/it/app/admin/invites",
  "/it/app/admin",
  "/it/app/placement",
  "/en/app/placement",
];

/** Every page's violations, so one run lists them all. */
async function violationsOn(page: Page, paths: readonly string[]) {
  const all: Record<string, unknown[]> = {};
  for (const path of paths) {
    const found = await violationsOf(page, path);
    if (found.length > 0) all[path] = found;
  }
  return all;
}

async function violationsOf(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map((node) => node.target.join(" ")),
  }));
  return found;
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`axe, ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test("the public pages", async ({ page }) => {
      expect(await violationsOn(page, PUBLIC)).toEqual({});
    });

    test("Today, a lesson and the admin area", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      expect(await violationsOn(page, SIGNED_IN)).toEqual({});
    });

    test("the placement test under way", async ({ page }) => {
      await signInWithCode(page, ADMIN_EMAIL);
      await page.goto("/it/app/placement");
      await page.getByTestId("placement-start").click();
      await page.waitForURL(/\/it\/app\/placement\/run$/);
      expect(await violationsOn(page, ["/it/app/placement/run", "/en/app/placement/run"])).toEqual({});
    });
  });
}

test("the dark scheme follows the system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/it");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});
