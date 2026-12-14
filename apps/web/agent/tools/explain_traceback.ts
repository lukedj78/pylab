import { explainError } from "@pylab/services";
import { defineTool } from "eve/tools";
import { z } from "zod";
import { approvalFor } from "../lib/authority";
import { NO_SESSION, turnLearner } from "../lib/learner";

/**
 * A Python error in plain words (PRD US-9, authority "alone"). The common errors come from a static map with no
 * model call; the rest from `traceback_explain` (Haiku, low effort), within the learner's daily tutor cap. The learner
 * comes from the session, never from the input.
 */
export default defineTool({
  description:
    "Explain a Python error from the learner's practice code in one or two plain sentences: what Python was doing on that line and what usually causes it. Never writes the fix.",
  inputSchema: z.object({
    code: z.string().max(100_000).describe("The learner's code that raised the error."),
    errorType: z.string().max(100).describe("The exception class, e.g. TypeError."),
    message: z.string().max(2_000),
    line: z.number().int().positive().nullable().describe("The line in the learner's code, when known."),
    traceback: z.string().max(10_000).default(""),
    lang: z.enum(["en", "it"]).describe("The language of the interface."),
  }),
  approval: approvalFor("explain_traceback"),
  async execute(input, ctx) {
    const learner = turnLearner(ctx.session);
    if (!learner) return NO_SESSION;
    return explainError(learner, {
      code: input.code,
      error: { type: input.errorType, message: input.message, line: input.line, traceback: input.traceback },
      lang: input.lang,
    });
  },
});
