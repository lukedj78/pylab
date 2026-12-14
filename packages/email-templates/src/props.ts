import type { AccessCodeEmailProps } from "../emails/access-code.tsx";
import type { BetaInviteEmailProps } from "../emails/beta-invite.tsx";
import type { WelcomeEmailProps } from "../emails/welcome.tsx";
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

function greetingOf(locale: EmailLocale, name: string | null) {
  const common = translator(locale, "Email.common");
  return name ? common("greeting", { name }) : common("greetingAnonymous");
}

/** The beta invitation: `url` is the one-time link, `days` how long it works (the services' INVITE_DAYS). */
export function betaInviteProps(
  locale: EmailLocale,
  to: { email: string },
  url: string,
  days: number,
): BetaInviteEmailProps & { subject: string } {
  const t = translator(locale, "Email.invite");
  return {
    locale,
    url,
    subject: t("subject"),
    layout: layoutCopy(locale),
    copy: {
      preview: t("preview"),
      heading: t("heading"),
      greeting: greetingOf(locale, null),
      intro: t("intro"),
      cta: t("cta"),
      validity: t("validity", { days }),
      fallback: t("fallback"),
      footer: t("footer", { email: to.email }),
    },
  };
}

/** The welcome email: `url` is the placement test. */
export function welcomeProps(
  locale: EmailLocale,
  to: AuthRecipient,
  url: string,
): WelcomeEmailProps & { subject: string } {
  const t = translator(locale, "Email.welcome");
  return {
    locale,
    url,
    subject: t("subject"),
    layout: layoutCopy(locale),
    copy: {
      preview: t("preview"),
      heading: t("heading"),
      greeting: greetingOf(locale, to.name),
      intro: t("intro"),
      steps: [1, 2, 3].map((n) => ({ title: t(`step${n}Title`), body: t(`step${n}Body`) })),
      cta: t("cta"),
      footer: t("footer", { email: to.email }),
    },
  };
}
