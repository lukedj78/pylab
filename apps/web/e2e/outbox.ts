import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { emailOutbox } from "../playwright.config";

/**
 * The sign-in codes emailed to this address so far, oldest first (the app writes each email to the outbox file in
 * these tests). Other emails, such as the welcome sent on sign-up, carry no code and are skipped.
 */
export async function codesTo(email: string): Promise<string[]> {
  const lines = (await readFile(emailOutbox, "utf8").catch(() => "")).trim().split("\n").filter(Boolean);
  return lines
    .map((line) => JSON.parse(line) as { to: string; text: string })
    .filter((message) => message.to === email)
    .map((message) => message.text.match(/^(\d{6})$/m)?.[1])
    .filter((code): code is string => Boolean(code));
}

/**
 * The newest code to this address, once more than `after` codes have been sent: read the count before the action
 * that sends one, so a code from an earlier sign-in is never taken for the new one.
 */
export async function latestCode(email: string, after = 0): Promise<string> {
  let code = "";
  await expect
    .poll(async () => {
      const codes = await codesTo(email);
      code = codes.length > after ? (codes.at(-1) ?? "") : "";
      return code;
    })
    .toMatch(/^\d{6}$/);
  return code;
}

/** Signs in through the API with the emailed code (the page itself is tested in access.e2e.ts). */
export async function signInWithCode(page: Page, email: string) {
  const before = (await codesTo(email)).length;
  const sent = await page.request.post("/api/auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
  });
  expect(sent.ok()).toBe(true);
  const otp = await latestCode(email, before);
  const signedIn = await page.request.post("/api/auth/sign-in/email-otp", { data: { email, otp } });
  expect(signedIn.ok()).toBe(true);
}
