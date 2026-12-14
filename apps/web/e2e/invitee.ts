import { randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import pg from "pg";
import en from "../messages/en.json" with { type: "json" };
import it from "../messages/it.json" with { type: "json" };
import { databaseUrl } from "../playwright.config";
import { latestCode } from "./outbox";

export type Lang = "en" | "it";

/** A sentence of the app in a language, by its key in messages/*.json ("Today.startP1"). */
export function say(lang: Lang, key: string): string {
  let node: unknown = lang === "it" ? it : en;
  for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
  if (typeof node !== "string") throw new Error(`no message ${key}`);
  return node;
}

/** An invite written straight into the e2e database, as the admin page would make it; `expired` dates it a day back. */
export async function makeInvite({ expired = false } = {}): Promise<string> {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join("");
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(
      "insert into signup_invite (code, note, expires_at) values ($1, 'e2e', now() + ($2 || ' days')::interval)",
      [code, expired ? "-1" : "7"],
    );
  } finally {
    await client.end();
  }
  return code;
}

/** A new person, not an admin, opens an invite, creates the account with the emailed code and lands on Today. */
export async function signUpWithInvite(page: Page, lang: Lang, email: string) {
  const code = await makeInvite();
  await page.goto(`/${lang}/invite/${code}`);
  await expect(page.getByText(say(lang, "Invite.title"))).toBeVisible();
  await page.getByLabel(say(lang, "Auth.fields.email")).fill(email);
  await page.getByRole("button", { name: say(lang, "Invite.submit") }).click();
  await page.getByRole("textbox", { name: say(lang, "Auth.code.label") }).fill(await latestCode(email));
  await page.waitForURL(new RegExp(`/${lang}/app$`));
}

/** A unique address for this run, so the tests can run again on the same database. */
export const freshEmail = (who: string) => `${who}-${Date.now()}-${randomInt(1_000_000)}@e2e.test`;

/** Replaces the editor's code: select all, then insert the text as is (no auto-closed brackets or indentation). */
export async function typeCode(page: Page, lang: Lang, code: string) {
  await page.getByRole("textbox", { name: say(lang, "Lesson.codeEditor") }).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(code);
}
