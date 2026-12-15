import { type AgentPrincipal, type Learner, learnerFromPrincipal } from "@pylab/services";

export type TurnSession = { auth: { current?: AgentPrincipal | null; initiator?: AgentPrincipal | null } };

/**
 * The person of this turn, from the session eve authenticated (channels/eve.ts), never from the model's input: no
 * tool takes a user id (PRD §Technical constraints, RLS with `withUser`). Null without a PyLab session (`eve dev`,
 * `eve eval`): the tool then refuses with NO_SESSION.
 */
export function turnLearner(session: TurnSession): Learner | null {
  return learnerFromPrincipal(session.auth.current ?? session.auth.initiator);
}

export const NO_SESSION = {
  error: "No PyLab session: this tool only works for a signed-in learner. Tell the person to sign in.",
} as const;
