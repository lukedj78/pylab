import "server-only";
import { appendFile } from "node:fs/promises";
import type { SendAuthEmail } from "@pylab/auth";
import type { AuthEnv } from "@pylab/config";
import { Resend } from "resend";

/**
 * Transactional email through Resend (sending domain in the EU region, set in the Resend dashboard).
 * Outside production: with RESEND_DEV_TO every email goes there instead of the real recipient; without it, or without
 * a Resend key, the email is printed to the server console so sign-in works locally with no account (the code is in it).
 */
/** An email ready to send; `headers` carries List-Unsubscribe on the emails a person can turn off. */
export type OutgoingEmail = Parameters<SendAuthEmail>[0] & { headers?: Record<string, string> };

export function createEmailSender(env: AuthEnv): (email: OutgoingEmail) => Promise<void> {
  const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
  const production = env.NODE_ENV === "production";

  return async (email) => {
    const to = production ? email.to : env.RESEND_DEV_TO || null;
    if (!resend || !env.EMAIL_FROM || !to) {
      if (production) throw new Error("Email is not configured: RESEND_API_KEY and EMAIL_FROM are required");
      console.info(`[email] to ${email.to}: ${email.subject}\n${email.text}`);
      // The end-to-end tests read the sign-in code from here (EMAIL_OUTBOX_FILE, never set in production).
      if (env.EMAIL_OUTBOX_FILE) {
        await appendFile(
          env.EMAIL_OUTBOX_FILE,
          `${JSON.stringify({ to: email.to, subject: email.subject, text: email.text })}\n`,
        );
      }
      return;
    }
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to,
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.headers ? { headers: email.headers } : {}),
    });
    if (error) throw new Error(`Resend refused the email: ${error.name}`);
  };
}
