import type { Page } from "@playwright/test";
import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { signInWithCode } from "./outbox";

/**
 * The design system's fonts (DESIGN.md: IBM Plex Sans for the interface, JetBrains Mono for code) are the ones the
 * browser actually loads and uses, not a system fallback (issue #49). `document.fonts.check` alone would say yes for a
 * family nobody declared, so the faces must also be declared and loaded.
 */
async function loadedFamilies(page: Page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    return {
      loaded: [...new Set([...document.fonts].filter((face) => face.status === "loaded").map((face) => face.family))],
      declared: [...new Set([...document.fonts].map((face) => face.family.replaceAll('"', "")))],
      check: document.fonts.check('16px "IBM Plex Sans"') && document.fonts.check('14px "JetBrains Mono"'),
    };
  });
}

for (const path of ["/it", "/en/sign-in", "/it/invite"]) {
  test(`${path} is set in IBM Plex Sans, with JetBrains Mono loaded`, async ({ page }) => {
    await page.goto(path);
    await expectThemeFonts(page);
  });
}

test("the signed-in pages use the same fonts: Today and the admin area", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  for (const path of ["/it/app", "/it/app/admin/users"]) {
    await page.goto(path);
    await expectThemeFonts(page);
  }
});

async function expectThemeFonts(page: Page) {
  const fonts = await loadedFamilies(page);
  expect(fonts.declared).toEqual(expect.arrayContaining(["IBM Plex Sans", "JetBrains Mono"]));
  expect(fonts.loaded.map((family) => family.replaceAll('"', ""))).toEqual(
    expect.arrayContaining(["IBM Plex Sans", "JetBrains Mono"]),
  );
  expect(fonts.check).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?IBM Plex Sans"?,/);
}

test("the lesson editor is set in JetBrains Mono", async ({ page }) => {
  await signInWithCode(page, ADMIN_EMAIL);
  await page.goto("/en/app/lesson/p1-m1-l1");
  const editor = page.getByRole("textbox", { name: "Code editor" }).or(page.locator("[data-slot=code-editor]")).first();
  await expect(editor).toBeVisible();
  expect(await editor.evaluate((node) => getComputedStyle(node).fontFamily)).toMatch(/^"?JetBrains Mono"?,/);
  const fonts = await loadedFamilies(page);
  expect(fonts.loaded.map((family) => family.replaceAll('"', ""))).toEqual(
    expect.arrayContaining(["IBM Plex Sans", "JetBrains Mono"]),
  );
});
