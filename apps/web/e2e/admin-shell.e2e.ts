import { ADMIN_EMAIL } from "../playwright.config";
import { expect, test } from "./coverage";
import { signInWithCode } from "./outbox";

/** The admin shell (boards J0–J3): sidebar with groups, folding to icons, the phone drawer, the breadcrumb. */
test.describe("admin shell, desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the sidebar has the groups, marks the page and keeps its fold", async ({ page }) => {
    await signInWithCode(page, ADMIN_EMAIL);
    await page.goto("/en/app/admin/users");
    const sidebar = page.getByTestId("admin-sidebar");
    await expect(sidebar).toBeVisible();
    for (const name of ["Users", "Invites", "Exercises", "AI spend", "Measures"]) {
      await expect(sidebar.getByRole("link", { name })).toBeVisible();
    }
    await expect(sidebar.getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
    const crumb = page.getByRole("navigation", { name: "You are here" });
    await expect(crumb).toContainText("Admin");
    await expect(crumb).toContainText("Users");
    expect((await sidebar.boundingBox())?.width).toBe(248);

    await page.getByTestId("admin-sidebar-toggle").click();
    await expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect((await sidebar.boundingBox())?.width).toBe(72);
    await expect(sidebar.getByRole("link", { name: "Invites" })).toBeVisible();
    await sidebar.getByRole("link", { name: "Invites" }).hover();
    await expect(page.locator("[role=tooltip][data-open]")).toContainText("Invites");

    // The server renders the saved width: no change after hydration.
    expect((await page.context().cookies()).find((c) => c.name === "pylab-admin-nav")?.value).toBe("collapsed");
    await page.reload();
    expect((await page.getByTestId("admin-sidebar").boundingBox())?.width).toBe(72);
    await page.getByTestId("admin-sidebar-toggle").click();
    expect((await page.getByTestId("admin-sidebar").boundingBox())?.width).toBe(248);
  });
});

test.describe("admin shell, phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("the sidebar is a drawer that closes with Esc and on a link", async ({ page }) => {
    await signInWithCode(page, ADMIN_EMAIL);
    await page.goto("/en/app/admin/users");
    await expect(page.getByTestId("admin-sidebar")).toBeHidden();
    await page.getByTestId("admin-menu").click();
    const drawer = page.getByTestId("admin-drawer");
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await page.getByTestId("admin-menu").click();
    await expect(drawer).toBeVisible();
    // Focus stays in the drawer while it is open.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="admin-drawer"]'))).toBe(true);
    // A tap outside closes it.
    await page.mouse.click(380, 400);
    await expect(drawer).toBeHidden();
    await page.getByTestId("admin-menu").click();
    await drawer.getByRole("link", { name: "Invites" }).click();
    await expect(page).toHaveURL(/\/app\/admin\/invites/);
    await expect(drawer).toBeHidden();
  });
});
