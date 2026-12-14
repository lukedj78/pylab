import type { EmailLocale } from "./i18n.ts";
import { type RenderedEmail, renderAccessCodeEmail } from "./render.tsx";

export type EmailPreview = { id: "code"; name: string; message: RenderedEmail };

/** Every email rendered through the real renderer and copy, with fixed data: the previews and the tests use it. */
export async function emailPreviews(locale: EmailLocale): Promise<EmailPreview[]> {
  const to = { email: "luca@example.com", name: "Luca" };
  return [{ id: "code", name: "Access code", message: await renderAccessCodeEmail(locale, to, "481902") }];
}
