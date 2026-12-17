import { z } from "zod";

/**
 * Agent authority (PRD §Tabella di autorità degli agenti): what an agent may do alone, only after the person says
 * yes, or never. This table is the single source: the agent derives every tool's approval from it, its approval
 * policy refuses anything the table does not allow, and the tests read it to check both.
 */

/** The four agents of the PRD (Solution overview, 6). The progress agent is rules in code, no model. */
export const agentRoles = ["tutor", "exercise", "assessor", "progress"] as const;
export const agentRoleSchema = z.enum(agentRoles);
export type AgentRole = z.infer<typeof agentRoleSchema>;

/** alone: no question asked · ask_first: a person approves each call · never: no agent has a way to do it. */
export const agentAuthorityLevels = ["alone", "ask_first", "never"] as const;
export const agentAuthoritySchema = z.enum(agentAuthorityLevels);
export type AgentAuthority = z.infer<typeof agentAuthoritySchema>;

export const agentActions = [
  // PRD table, row by row.
  "explain_concept",
  "explain_traceback",
  "give_hint",
  "draft_exercise",
  "plan_next_session",
  "review_final_project",
  "call_model_for_ai_project",
  "show_practice_solution",
  "switch_learning_path",
  "change_subscription",
  "cancel_subscription",
  "answer_test_item",
  "submit_exam",
  "read_hidden_tests",
  "delete_account",
] as const;
export const agentActionSchema = z.enum(agentActions);
export type AgentAction = z.infer<typeof agentActionSchema>;

export type AgentAuthorityRule =
  | { authority: "alone" }
  /** `consent` is the sentence the person sees before saying yes. `{name}` placeholders come from the tool's input. */
  | { authority: "ask_first"; consent: string }
  | { authority: "never"; why: string };

export const agentAuthority = {
  explain_concept: { authority: "alone" },
  explain_traceback: { authority: "alone" },
  give_hint: { authority: "alone" },
  // A draft is used only after its reference solution passes its tests (packages/sandbox).
  draft_exercise: { authority: "alone" },
  plan_next_session: { authority: "alone" },
  // Only the open part of a P4–P5 final project: readability and structure. Correctness is the tests' job.
  review_final_project: { authority: "alone" },
  // The AI exam's final project (#20): the learner's program calls a real model through PyLab's endpoint, which calls
  // it alone but only within the cap per attempt (refused past it), with the key on the server, never in the sandbox.
  call_model_for_ai_project: { authority: "alone" },
  show_practice_solution: {
    authority: "ask_first",
    consent: "Do you want to see the solution? The exercise will not count as solved.",
  },
  switch_learning_path: {
    authority: "ask_first",
    consent: "Moves you to the {path} path. Your progress on the current path is kept.",
  },
  change_subscription: {
    authority: "ask_first",
    consent: "Starts the {plan} plan at {price}. You can cancel any time from your account.",
  },
  cancel_subscription: {
    authority: "ask_first",
    consent: "Cancels your subscription. You keep access until the end of the period you paid for.",
  },
  answer_test_item: {
    authority: "never",
    why: "The placement test and the exams measure the person, not the agent.",
  },
  submit_exam: { authority: "never", why: "Only the person submits a level-up exam." },
  read_hidden_tests: { authority: "never", why: "Hidden tests never leave the server sandbox." },
  delete_account: { authority: "never", why: "Only the person deletes the account, by hand." },
} as const satisfies Record<AgentAction, AgentAuthorityRule>;

/** The actions no agent may take: no tool exists for them, and the agent's policy denies any call that names one. */
export type NeverAction = {
  [A in AgentAction]: (typeof agentAuthority)[A]["authority"] extends "never" ? A : never;
}[AgentAction];
export type AllowedAction = Exclude<AgentAction, NeverAction>;

export type AgentToolSpec = { role: AgentRole; action: AllowedAction };

/**
 * The registry's door: every tool row goes through it. The type already refuses a "never" action; this refuses it at
 * run time too (a cast, a JSON import, a hand-edited table), so the module that lists such a tool fails to load and
 * the agent cannot start with it.
 */
export function defineAgentTools<const T extends Record<string, AgentToolSpec>>(tools: T): T {
  for (const [name, spec] of Object.entries(tools)) {
    const rule: AgentAuthorityRule | undefined = agentAuthority[spec.action as AgentAction];
    if (!rule) throw new Error(`Tool "${name}" names an action the authority table does not have: "${spec.action}".`);
    if (rule.authority === "never") {
      throw new Error(`Tool "${name}" cannot be registered: "${spec.action}" is a never action. ${rule.why}`);
    }
    if (!agentRoleSchema.safeParse(spec.role).success) {
      throw new Error(`Tool "${name}" names a role PyLab does not have: "${spec.role}".`);
    }
  }
  return tools;
}

/**
 * Every tool the agent has (apps/web/agent/tools/<name>.ts, one file per tool), with the role it serves and the action
 * it takes. A tool for a "never" action cannot be written here: `action` only accepts allowed actions, and
 * `defineAgentTools` throws if one gets in anyway. Each new tool adds its row here first; the agent's tests check that
 * the rows and the files in tools/ match one to one. The first tools arrive with the traceback explanation (#24), the
 * graded hints (#25) and the exercise drafts (#34).
 */
export const agentTools = defineAgentTools({
  explain_traceback: { role: "tutor", action: "explain_traceback" },
  give_hint: { role: "tutor", action: "give_hint" },
  // The final project's rubric (#164): a workflow that asks the assessor subagent, never the learner.
  review_final_project: { role: "assessor", action: "review_final_project" },
});
export type AgentToolName = keyof typeof agentTools;

export function isAgentToolName(name: string): name is AgentToolName {
  return Object.hasOwn(agentTools, name);
}

/**
 * The authority of a tool call by the tool's name. A name the registry does not know is "never": fail closed, so a
 * tool added without a row here (or a default tool switched back on) is refused rather than let through.
 */
export function toolAuthority(name: string): AgentAuthorityRule {
  if (!isAgentToolName(name)) {
    // A call named after a never action gets the table's reason, so the model reads why, not just "unknown".
    const action = agentActionSchema.safeParse(name);
    if (action.success && agentAuthority[action.data].authority === "never") return agentAuthority[action.data];
    return { authority: "never", why: `"${name}" is not a registered PyLab tool.` };
  }
  const spec: AgentToolSpec = agentTools[name];
  return agentAuthority[spec.action];
}

/** The consent sentence with its `{name}` placeholders filled from the input; unknown placeholders stay as written. */
export function consentSentence(template: string, values: Record<string, unknown> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key];
    return typeof value === "string" || typeof value === "number" ? String(value) : match;
  });
}
