import type { Learner } from "@pylab/services";
import { defineWorkflowTool, type WorkflowStepToolContext } from "eve/tools";
import { z } from "zod";
import { approvalFor } from "../lib/authority";
import { NO_SESSION } from "../lib/no-session";

/**
 * The final project's rubric (PRD §Regole dell'esame, #164; authority "alone"): for the learner of the session, the
 * runs their P4–P5 attempt still needs, each asked of the declared assessor subagent through `ctx.agent("assessor")`
 * in a session of its own, with the draft schema as `outputSchema`. The draft goes back to @pylab/services, which
 * checks it in code, stores it and decides: two runs, a third when they disagree, a refused draft once more. A run
 * already stored is never asked again, so a call after a failure picks up where it stopped.
 *
 * The assessor never talks to the learner, and this tool tells the model only whether the rubric has decided: the
 * result is read on the exam's result page, never in the chat. Correctness was decided by the project's tests before
 * any of this runs.
 */
type Status = { status: "decided" | "assessing" | "none" };

/**
 * A bound for the loop: three runs, each tried twice (`RUBRIC_MAX_CALLS` in @pylab/services, checked by the tool's
 * test). Written here because the workflow body replays and takes nothing from the database's module graph; the
 * services stop it earlier anyway, with `none` or `stuck`.
 */
const MAX_CALLS = 6;

// The steps import @pylab/services (and the learner from the session) only when they run: the workflow body replays in
// a bundle without Node.js APIs, so nothing of the database's module graph may be imported at the top of this file.

async function learnerOf(ctx: WorkflowStepToolContext): Promise<Learner | null> {
  "use step";
  const { turnLearner } = await import("../lib/learner");
  return turnLearner(ctx.session);
}

async function nextAsk(learner: Learner, attemptId: string, lang: "en" | "it") {
  "use step";
  const { nextRubricAsk } = await import("@pylab/services");
  return nextRubricAsk(learner, { attemptId, lang });
}

async function submitDraft(
  learner: Learner,
  input: { attemptId: string; run: number; try: number; draft: unknown; lang: "en" | "it"; answered?: boolean },
) {
  "use step";
  const { submitRubricDraft } = await import("@pylab/services");
  return submitRubricDraft(learner, input);
}

async function logFailure(attemptId: string, run: number, reason: string) {
  "use step";
  console.error(`[exam] the assessor did not answer run ${run} of attempt ${attemptId} (${reason})`);
}

export default defineWorkflowTool({
  description:
    "Assess the readability and structure of the learner's P4–P5 final project after its tests passed, with the assessor's rubric. Use only when the app asks for it, with the exam attempt's id. Returns only whether the rubric has decided.",
  inputSchema: z.object({
    attemptId: z.uuid().describe("The exam attempt whose final project is waiting for its rubric."),
    lang: z.enum(["en", "it"]).describe("The language of the interface."),
  }),
  approval: approvalFor("review_final_project"),
  async execute(input, ctx): Promise<Status | typeof NO_SESSION> {
    "use workflow";
    const learner = await learnerOf(ctx);
    if (!learner) return NO_SESSION;
    const base = (ask: { run: number; try: number }) => ({ attemptId: input.attemptId, run: ask.run, try: ask.try });
    let asked = false;
    for (let call = 0; call < MAX_CALLS; call++) {
      const ask = await nextAsk(learner, input.attemptId, input.lang);
      if (ask.kind === "none") return { status: asked ? "decided" : "none" };
      if (ask.kind === "stuck") return { status: "assessing" };
      asked = true;
      // A session of its own per run: a run never reads another's draft.
      const response = await ctx.agent("assessor").send(ask.message, {
        outputSchema: ask.outputSchema,
        signal: ctx.abortSignal,
      });
      const result = await response.result();
      if (result.status === "cancelled") return { status: "assessing" };
      if (result.status === "failed") {
        await logFailure(input.attemptId, ask.run, result.error.message);
        // Stored as a try, so an attempt never takes more than six calls; the next call asks the next try.
        await submitDraft(learner, { ...base(ask), draft: null, lang: input.lang, answered: false });
        return { status: "assessing" };
      }
      const outcome = await submitDraft(learner, { ...base(ask), draft: result.data ?? null, lang: input.lang });
      if (outcome.finished) return { status: "decided" };
    }
    return { status: "assessing" };
  },
});
