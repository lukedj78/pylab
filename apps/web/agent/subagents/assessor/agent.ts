import { defineAgent, defineDynamic } from "eve";
import { turnModelSelection } from "../../lib/model";

/**
 * The assessor (PRD §Agenti): a declared subagent that reviews only the open part of a P4–P5 final project, its
 * readability and structure, and returns a structured draft. Whether the code works is never its call: the tests in
 * the sandbox decide it, before the assessor is asked anything. It never talks to the learner.
 *
 * - `tool: false`: the root model cannot call it. Only a workflow tool reaches it, through `ctx.agent("assessor")`
 *   with the draft schema as `outputSchema`: tools/review_final_project.ts (#164), which hands the draft to
 *   @pylab/services to be checked in code and stored.
 * - Model: the ModelRouter's `assess` task (AI_MODEL_ASSESS, else AI_MODEL_DEFAULT, else Claude Sonnet 5.5), at the
 *   effort of `code_review_final` in AI_CALLS (high, #55). The only Sonnet call in PyLab. The spend ledger records it
   as `code_review_final`, for the person whose project it is: a child session runs with the sender's auth (#149).
 * - No tools at all: it reads the message and answers. It never sees hidden tests or exam items.
 */
export default defineAgent({
  description: "Assessor: reviews the readability and structure of one final project. Never its correctness.",
  model: defineDynamic((ctx) => turnModelSelection("code_review_final", ctx.session)),
  defaultTools: false,
  tool: false,
});
