import { authenticateLearner, consumeTutorMessage, PYLAB_AUTHENTICATOR } from "@pylab/services";
import { type AuthFn, localDev, TooManyRequestsError } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";
import { secondsToUtcMidnight, sendsMessage } from "../lib/messages";

/**
 * The person signed in to PyLab. The browser reaches the agent same-origin through withEve(), so the app's session
 * cookie arrives with every request and @pylab/services turns it into a Learner (Better Auth, read from the same
 * database: a missing or expired session answers 401). eve records the caller as the session's member: another
 * person's session id answers 404/409.
 */
const pylabSession: AuthFn<Request> = async (request) => {
  const learner = await authenticateLearner(request.headers);
  if (!learner) return null;
  // Each message the person sends runs the chat model (a hint, a traceback explained): a per-person daily cap, counted
  // before any model work (DAILY_LIMITS in @pylab/services). Reading a session or its stream is not counted.
  if (sendsMessage(request) && !(await consumeTutorMessage(learner)).allowed) {
    throw new TooManyRequestsError({ retryAfter: secondsToUtcMidnight() });
  }
  return {
    authenticator: PYLAB_AUTHENTICATOR,
    issuer: "pylab",
    principalId: learner.userId,
    principalType: "user",
    // Nothing else about the person goes on the principal: tools read what they need through @pylab/services.
    attributes: {},
  };
};

export default eveChannel({
  auth: [
    pylabSession,
    // `eve dev` and `eve eval` on this machine only; a production build rejects it (401). No vercelOidc(): nothing
    // outside the app calls this agent. learnerFromPrincipal ignores this principal, so tools refuse for it.
    localDev(),
  ],
});
