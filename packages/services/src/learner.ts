/**
 * The person a request or an agent turn acts for. Pages build it from the verified Better Auth session, the agent from
 * the session's principal, never from a model's input: a service can only ever act for the person who is signed in.
 * Nothing else about them reaches an agent.
 */
export type Learner = { userId: string };

/** The principal the agent runtime puts on a session: the subset this facade reads. */
export type AgentPrincipal = {
  authenticator?: string;
  principalId?: string;
  principalType?: string;
  attributes?: Record<string, unknown>;
};

/** The authenticator name the web app's session stamps on its principals. */
export const PYLAB_AUTHENTICATOR = "pylab-session";

/**
 * The Learner of a turn from the agent's principal. Only a principal the PyLab session authenticator issued counts:
 * a development stand-in caller and anything else gets null, and the tools then refuse.
 */
export function learnerFromPrincipal(principal: AgentPrincipal | undefined | null): Learner | null {
  if (!principal || principal.authenticator !== PYLAB_AUTHENTICATOR) return null;
  if (principal.principalType !== "user" || !principal.principalId) return null;
  return { userId: principal.principalId };
}
