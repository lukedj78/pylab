import type { EmailLocale } from "./i18n.ts";
import { type RenderedEmail, renderAccessCodeEmail, renderBetaInviteEmail, renderWelcomeEmail } from "./render.tsx";

export type EmailPreview = { id: "code" | "invite" | "welcome"; name: string; message: RenderedEmail };

/** Every email rendered through the real renderer and copy, with fixed data: the previews and the tests use it. */
export async function emailPreviews(locale: EmailLocale): Promise<EmailPreview[]> {
  const to = { email: "luca@example.com", name: "Luca" };
  const origin = "https://pylab.app";
  return [
    { id: "code", name: "Access code", message: await renderAccessCodeEmail(locale, to, "481902") },
    {
      id: "invite",
      name: "Beta invite",
      message: await renderBetaInviteEmail(locale, to, `${origin}/${locale}/invite/7Hk2x9Qa`, 14),
    },
    {
      id: "welcome",
      name: "Welcome",
      message: await renderWelcomeEmail(locale, to, `${origin}/${locale}/app/placement`),
    },
  ];
}
