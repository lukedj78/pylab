import { type Auth, createAuth, getCaller } from "@pylab/auth";
import { readAuthEnv } from "@pylab/config";
import { getDb } from "@pylab/db";
import type { Learner } from "./learner.ts";

/**
 * The learner's own PyLab session for the agent. The agent runs as its own service beside Next (eve/next), so it
 * cannot use the web app's Better Auth instance: it builds one on the same database and secret, which only ever reads
 * sessions. Sign-up and access-code emails are sent by the web app; this instance refuses to.
 */
const g = globalThis as unknown as { __pylabSessionAuth?: Auth | null };

function sessionAuth(): Auth | null {
  if (g.__pylabSessionAuth !== undefined) return g.__pylabSessionAuth;
  try {
    const env = readAuthEnv();
    const baseURL = env.BETTER_AUTH_URL ?? (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined);
    g.__pylabSessionAuth = createAuth({
      db: getDb(),
      secret: env.BETTER_AUTH_SECRET,
      baseURL,
      sendEmail: async () => {
        throw new Error("the agent's session reader sends no email: sign-up and access codes run in the web app");
      },
    });
  } catch {
    // No auth environment (`eve dev`, `eve eval`, a build): no request is a PyLab session, and the channel falls
    // through to its next entry (localDev, on this machine only).
    g.__pylabSessionAuth = null;
  }
  return g.__pylabSessionAuth;
}

/** For tests: set (or forget, with undefined) the cached session reader. */
export function resetSessionAuth(auth?: Auth | null) {
  g.__pylabSessionAuth = auth;
}

/**
 * The web app's signed-in person, from the request's cookies (the browser reaches the agent same-origin, so the Better
 * Auth session cookie arrives with every request). A missing, expired or forged session is null; so is a failure to
 * read it, which the channel answers with 401.
 */
export async function authenticateLearner(headers: Headers): Promise<Learner | null> {
  const auth = sessionAuth();
  if (!auth) return null;
  try {
    const caller = await getCaller(auth, headers);
    return caller ? { userId: caller.userId } : null;
  } catch {
    return null;
  }
}
