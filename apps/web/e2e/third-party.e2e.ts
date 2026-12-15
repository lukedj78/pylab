import { expect, test } from "./coverage";

/** The public and sign-in pages (area A) load nothing from another origin: no request leaves for a third party (#177). */
const PAGES = ["/en", "/it", "/en/sign-in", "/it/sign-in", "/en/invite/ABCDEFGHJK"];

for (const path of PAGES) {
  test(`${path} makes no request to another origin`, async ({ page, baseURL }) => {
    const own = new URL(baseURL ?? "http://localhost").origin;
    const foreign: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith("http") && url.origin !== own) foreign.push(request.url());
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(foreign).toEqual([]);
  });
}

test("the sign-in photo is served by the app", async ({ page }) => {
  await page.goto("/en/sign-in");
  const photo = page.locator("aside img");
  await expect(photo).toHaveCount(1);
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const response = await page.request.get("/auth-photo.jpg");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/jpeg");
});
