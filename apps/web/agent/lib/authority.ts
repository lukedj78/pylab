import { type AgentToolName, consentSentence, toolAuthority } from "@pylab/contracts";
import { type Approval, type ApprovalPolicy, always, never } from "eve/tools/approval";

/**
 * The approval of one tool, from the authority table (PRD §Tabella di autorità degli agenti). "alone" runs without asking; "ask
 * first" asks the person every time, with the PRD's sentence filled from the call (`values` maps the input to the
 * sentence's placeholders). A tool for a "never" action cannot be registered (contracts `defineAgentTools` refuses it),
 * and if one ever got here, or a tool with no row in the registry, this throws when the tool loads.
 */
export function approvalFor<TInput>(
  tool: AgentToolName,
  values?: (input: TInput) => Record<string, unknown>,
): Approval<TInput> {
  const rule = toolAuthority(tool);
  switch (rule.authority) {
    case "alone":
      return never();
    case "ask_first":
      return {
        request: always(),
        prompt: ({ input }) =>
          consentSentence(rule.consent, values ? values(input as TInput) : (input as Record<string, unknown>)),
      };
    default:
      throw new Error(`"${tool}" takes an action no agent may take`);
  }
}

/**
 * The agent-wide policy (agent.ts `approval`): every call the model makes goes through it, on top of the tool's own.
 * Unknown tools and "never" actions are denied with the reason the model reads; "ask first" waits for the person.
 */
export const authorityPolicy: ApprovalPolicy = ({ toolName }) => {
  const rule = toolAuthority(toolName);
  if (rule.authority === "never") return { type: "denied", reason: rule.why };
  if (rule.authority === "ask_first") return "user-approval";
  return undefined; // alone: the tool's own decision
};
