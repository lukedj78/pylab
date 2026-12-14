import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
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
