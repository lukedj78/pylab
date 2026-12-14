import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { emailOutbox } from "../playwright.config";

/** The code in the latest email to this address (the app writes each email to the outbox file in these tests). */
export async function latestCode(email: string): Promise<string> {
  let code = "";
  await expect
    .poll(async () => {
      const lines = (await readFile(emailOutbox, "utf8").catch(() => "")).trim().split("\n").filter(Boolean);
      const last = lines
        .map((l) => JSON.parse(l) as { to: string; text: string })
        .filter((m) => m.to === email)
        .at(-1);
      code = last?.text.match(/^(\d{6})$/m)?.[1] ?? "";
      return code;
    })
    .toMatch(/^\d{6}$/);
  return code;
}

/** The code of an email sent after `previous` was read: waits until the newest code is a different one. */
export async function nextCode(email: string, previous: string): Promise<string> {
  let code = "";
  await expect
    .poll(async () => {
      code = await latestCode(email);
      return code;
    })
    .not.toBe(previous);
  return code;
}

/** Signs in through the API with the emailed code (the page itself is tested in access.e2e.ts). */
export async function signInWithCode(page: Page, email: string) {
  const sent = await page.request.post("/api/auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
  });
  expect(sent.ok()).toBe(true);
  const otp = await latestCode(email);
  const signedIn = await page.request.post("/api/auth/sign-in/email-otp", { data: { email, otp } });
  expect(signedIn.ok()).toBe(true);
}
