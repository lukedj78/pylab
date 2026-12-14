import { render } from "react-email";
import AccessCodeEmail from "../emails/access-code.tsx";
import type { EmailLocale } from "./i18n.ts";
import { type AuthRecipient, accessCodeProps } from "./props.ts";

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
