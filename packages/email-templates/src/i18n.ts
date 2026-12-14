import en from "../messages/en.json" with { type: "json" };
import it from "../messages/it.json" with { type: "json" };

/** The app's locales (apps/web/i18n): English and Italian. */
export const EMAIL_LOCALES = ["en", "it"] as const;
export type EmailLocale = (typeof EMAIL_LOCALES)[number];

export const emailMessages: Record<EmailLocale, typeof en> = { en, it };

export type Vars = Record<string, string | number>;
export type Translate = (key: string, vars?: Vars) => string;

/**
 * A translator over one namespace (`Email.verify`, `Brand`, …): `{name}` placeholders only, like the simple case of
 * next-intl's messages. A missing key throws, so a typo fails a test, not an email.
 */
export function translator(locale: EmailLocale, namespace: string): Translate {
  const root = lookup(emailMessages[locale], namespace);
  return (key, vars = {}) => {
    const value = lookup(root, key);
    if (typeof value !== "string") throw new Error(`Missing email message ${locale}:${namespace}.${key}`);
    return value.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
  };
}

function lookup(node: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (at, part) => (at && typeof at === "object" ? (at as Record<string, unknown>)[part] : undefined),
      node,
    );
}
