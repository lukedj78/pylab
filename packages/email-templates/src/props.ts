import type { AccessCodeEmailProps } from "../emails/access-code.tsx";
import { type EmailLocale, translator } from "./i18n.ts";

/** The recipient as the email needs it. `name` is printed: pass null unless it passed the display-name check. */
export type AuthRecipient = { email: string; name: string | null };

export function layoutCopy(locale: EmailLocale) {
  const brand = translator(locale, "Brand");
  return { brand: brand("name"), tagline: brand("tagline") };
}

/** Every string of the access-code email in the recipient's language, ready for the template. */
export function accessCodeProps(
  locale: EmailLocale,
  to: AuthRecipient,
  code: string,
): AccessCodeEmailProps & { subject: string } {
  const t = translator(locale, "Email.code");
  const common = translator(locale, "Email.common");
  return {
    locale,
    code,
    subject: t("subject", { code }),
    layout: layoutCopy(locale),
    copy: {
      preview: t("preview"),
      heading: t("heading"),
      greeting: to.name ? common("greeting", { name: to.name }) : common("greetingAnonymous"),
      intro: t("intro"),
      validity: t("validity"),
      ignore: t("ignore"),
      footer: t("footer", { email: to.email }),
    },
  };
}
