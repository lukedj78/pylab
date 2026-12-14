import { render } from "react-email";
import AccessCodeEmail from "../emails/access-code.tsx";
import BetaInviteEmail from "../emails/beta-invite.tsx";
import WelcomeEmail from "../emails/welcome.tsx";
import type { EmailLocale } from "./i18n.ts";
import { type AuthRecipient, accessCodeProps, betaInviteProps, welcomeProps } from "./props.ts";

/** What a sender needs: no attachments and no remote images, so opening the email loads nothing from outside. */
export type RenderedEmail = { to: string; subject: string; html: string; text: string };

/**
 * The sign-in email (the six-digit access code) as subject, HTML and plain text. The text is written, not derived
 * from the HTML: greeting first, then the code on its own line, so it reads well in a text-only client.
 */
export async function renderAccessCodeEmail(
  locale: EmailLocale,
  to: AuthRecipient,
  code: string,
): Promise<RenderedEmail> {
  const { subject, ...props } = accessCodeProps(locale, to, code);
  const html = await render(<AccessCodeEmail {...props} />);
  const c = props.copy;
  const text = `${c.greeting}\n\n${c.intro}\n\n${code}\n${c.validity}\n\n${c.ignore}\n\n${c.footer}\n`;
  return { to: to.email, subject, html, text };
}

/** The beta invitation to `to`, with the one-time `url` and the days it works. Text: greeting, intro, link on its own line. */
export async function renderBetaInviteEmail(
  locale: EmailLocale,
  to: { email: string },
  url: string,
  days: number,
): Promise<RenderedEmail> {
  const { subject, ...props } = betaInviteProps(locale, to, url, days);
  const html = await render(<BetaInviteEmail {...props} />);
  const c = props.copy;
  const text = `${c.greeting}\n\n${c.intro}\n\n${url}\n\n${c.validity}\n\n${c.footer}\n`;
  return { to: to.email, subject, html, text };
}

/** The welcome email, with the link to the placement test. */
export async function renderWelcomeEmail(locale: EmailLocale, to: AuthRecipient, url: string): Promise<RenderedEmail> {
  const { subject, ...props } = welcomeProps(locale, to, url);
  const html = await render(<WelcomeEmail {...props} />);
  const c = props.copy;
  const steps = c.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.body}`).join("\n");
  const text = `${c.greeting}\n\n${c.intro}\n\n${steps}\n\n${c.cta}: ${url}\n\n${c.footer}\n`;
  return { to: to.email, subject, html, text };
}
