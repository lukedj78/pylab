import AxeBuilder from "@axe-core/playwright";
import { baseURL } from "../playwright.config";
import { expect, test } from "./coverage";
import { freshEmail, say, signUpWithInvite } from "./invitee";

/**
 * The phone's bottom bar (#173, boards C1-phone, C6-phone, D1-phone): from Today the learner reaches Path, Review and
 * Account through it, the current one is marked, and axe is clean. On the desktop project the bar is not drawn.
 */
test("the phone bottom bar moves between Today, Path, Review and Account", async ({ page, context, isMobile }) => {
  // "Later" on the passkey offer (A5) is already answered, so that its dialog is not on Today under the bar.
  await context.addCookies([{ name: "pylab-passkey-later", value: "1", url: baseURL }]);
  await signUpWithInvite(page, "en", freshEmail("tabbar"));
  const bar = page.getByRole("navigation", { name: say("en", "App.tabs") });
  if (!isMobile) {
    await expect(bar).toBeHidden();
    return;
  }
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("link")).toHaveCount(4);
  await expect(bar.getByRole("link", { name: say("en", "App.today") })).toHaveAttribute("aria-current", "page");

  for (const [key, url] of [
    ["path", /\/en\/app\/path$/],
    ["review", /\/en\/app\/review$/],
    ["account", /\/en\/app\/account$/],
    ["today", /\/en\/app$/],
  ] as const) {
    await bar.getByRole("link", { name: say("en", `App.${key}`) }).click();
    await expect(page).toHaveURL(url);
    await expect(bar.getByRole("link", { name: say("en", `App.${key}`) })).toHaveAttribute("aria-current", "page");
    await expect(bar.locator('[aria-current="page"]')).toHaveCount(1);
    // The URL and the bar change before the new page is drawn: check it once its main heading is there.
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    // The page fades in: read its colours once every animation has ended.
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((animation) => animation.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY)
          .map((animation) => animation.finished.catch(() => undefined)),
      ),
    );
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  }
});
