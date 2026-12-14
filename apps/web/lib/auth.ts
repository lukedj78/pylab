import "server-only";
import { type Auth, createAuth } from "@pylab/auth";
import { readAdminEnv, readAuthEnv } from "@pylab/config";
import { getDb } from "@pylab/db";
import { createEmailSender } from "./email";

const g = globalThis as unknown as { __pylabAuth?: Auth };

/** The Better Auth instance, built on first use (never on import: `next build` has no database or secret). */
export function getAuth(): Auth {
  if (!g.__pylabAuth) {
    const env = readAuthEnv();
    const baseURL = env.BETTER_AUTH_URL ?? (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined);
    g.__pylabAuth = createAuth({
      db: getDb(),
      secret: env.BETTER_AUTH_SECRET,
      baseURL,
      sendEmail: createEmailSender(env),
      rootAdmins: () => readAdminEnv().ADMIN_EMAILS,
      signupOpen: () => readAdminEnv().SIGNUP_MODE === "open",
    });
  }
  return g.__pylabAuth;
}
