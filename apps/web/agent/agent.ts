import { guardedModel } from "@pylab/agent-kit";
import { guardFreeAnswer, installDatabaseSpendLedger } from "@pylab/services";
import { defineAgent, defineDynamic } from "eve";
import { authorityPolicy } from "./lib/authority";
import { turnModelSelection } from "./lib/model";

// The agent runs as its own service: its model calls go to the shared spend table too, so the monthly budget and
// /app/admin/spend count them, one `[ai-spend]` line per call. The database is opened on the first call, never at build.
installDatabaseSpendLedger();

/**
 * The root agent of PyLab: the tutor the learner talks to (PRD §Agenti). The other roles sit behind it:
 *
 * - exercise: drafts exercises through its own tool (#34); a draft is used only once its reference solution passes its
 *   tests in the sandbox.
 * - assessor: a declared subagent (subagents/assessor), reachable only from code, for the open part of a P4–P5 final
 *   project. Correctness is never a model's call: the tests decide it.
 * - progress: rules in code, no model; its tools only read what the rules decided.
 *
 * - Model: never named here. The ModelRouter (@pylab/agent-kit) resolves the `chat` task from the environment
 *   (AI_MODEL_CHAT, else AI_MODEL_DEFAULT, else Claude Haiku 5.5), at the effort of `chat_turn` in AI_CALLS (low;
 *   AI_EFFORT_CHAT_TURN overrides it). `defineDynamic` resolves it at run time, so `eve build` and `next build` need no
 *   provider or key. Each call is recorded in the spend ledger as `chat_turn`, with a reference to the person of the
   turn taken from the session (lib/model.ts, #149).
 * - Free answers: the model's text is checked on the server before it reaches the learner (guardFreeAnswer in
 *   @pylab/services, #52); one that carries a line of an exercise's solution is replaced by the curriculum's hint.
 * - `defaultTools: false`: no shell, files, web fetch or `agent`. Every tool PyLab has is a file in tools/, listed in
 *   @pylab/contracts `agentTools`, which refuses a tool for a "never" action.
 * - `approval`: the authority table (packages/contracts/src/authority.ts) for every call. "never" and any tool the
 *   table does not know are denied; "ask first" waits for the person. Tools carry the same rule with its consent
 *   sentence (lib/authority.ts); eve keeps the stricter of the two, so this policy can only add a gate.
 */
export default defineAgent({
  model: defineDynamic((ctx) => {
    const selection = turnModelSelection("chat_turn", ctx.session);
    return { ...selection, model: guardedModel(selection.model, guardFreeAnswer) };
  }),
  defaultTools: false,
  approval: authorityPolicy,
  limits: {
    // Cost cap per session window: beyond it eve asks the person before spending more; an unattended run stops.
    sessionUsage: ({ window }) =>
      window.inputTokens - window.cacheReadTokens >= 150_000 || window.outputTokens >= 20_000,
  },
});
