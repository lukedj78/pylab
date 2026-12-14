/**
 * The emails sign-in sends: the six-digit access code and, once per account, the welcome, in English or Italian. The template (React Email +
 * Tailwind) and its copy live in @pylab/email-templates.
 */

import { type EmailLocale, renderAccessCodeEmail, renderWelcomeEmail } from "@pylab/email-templates";
import { isSafeDisplayName } from "./display-name.ts";

export type AuthEmailLocale = EmailLocale;

export type AuthEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

/** Delivers one email. The app implements it with Resend; tests capture it. Must throw on failure. */
export type SendAuthEmail = (email: AuthEmail) => Promise<void>;

/** The header the sign-in pages send with a code request, so the email is in the language of the page. */
export const LOCALE_HEADER = "x-pylab-locale";

/**
 * The language of the code email: the page's own locale (LOCALE_HEADER), else the path of the page that asked
 * (Referer, `/it/sign-in`), else English.
 */
export function localeOfRequest(headers: Headers | undefined | null): AuthEmailLocale {
  const explicit = headers?.get(LOCALE_HEADER);
  if (explicit === "it" || explicit === "en") return explicit;
  try {
    const referer = headers?.get("referer");
    if (referer && /^\/it(\/|$)/.test(new URL(referer).pathname)) return "it";
  } catch {
    // An unreadable Referer says nothing about the language.
  }
  return "en";
}

/**
 * The access-code email. A known account is greeted by the name it signed up with, when that name passed the sign-up
 * check; a new address, or a name stored some other way, gets the greeting without a name.
 */
export function accessCodeEmail(
  to: { email: string; name: string | null | undefined },
  code: string,
  locale: AuthEmailLocale,
): Promise<AuthEmail> {
  const name = to.name && isSafeDisplayName(to.name) ? to.name.trim() : null;
  return renderAccessCodeEmail(locale, { email: to.email, name }, code);
}

/** The welcome email of a new account, with a link to the placement test on this app's origin. */
export function welcomeEmail(
  to: { email: string; name: string | null | undefined },
  origin: string,
  locale: AuthEmailLocale,
): Promise<AuthEmail> {
  const name = to.name && isSafeDisplayName(to.name) ? to.name.trim() : null;
  return renderWelcomeEmail(locale, { email: to.email, name }, `${origin.replace(/\/$/, "")}/${locale}/app/placement`);
}
