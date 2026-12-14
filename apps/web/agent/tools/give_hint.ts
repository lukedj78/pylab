import { giveHint } from "@pylab/services";
import { defineTool } from "eve/tools";
import { z } from "zod";
import { approvalFor } from "../lib/authority";
import { NO_SESSION, turnLearner } from "../lib/learner";

/**
 * The next graded hint on a practice exercise (PRD US-10, authority "alone"): at most three, each a little stronger,
 * never the solution (a hint that contains a line of it is replaced by the curriculum's own). Counted against the
 * daily tutor cap; `hint_requested` with its level. The learner comes from the session, never from the input.
 */
export default defineTool({
  description:
    "Give the learner the next graded hint (1 to 3) on the practice exercise they are working on. Never the solution. Use it when they ask for help on the current exercise.",
  inputSchema: z.object({
    lessonId: z.string().max(40).describe("The lesson id from the page context, e.g. p1-m1-l1."),
    itemId: z.string().max(20).describe("The exercise id from the page context, e.g. ex-p1-01."),
    code: z.string().max(100_000).describe("The learner's code as it is now."),
    lang: z.enum(["en", "it"]),
  }),
  approval: approvalFor("give_hint"),
  async execute(input, ctx) {
    const learner = turnLearner(ctx.session);
    if (!learner) return NO_SESSION;
    try {
      return await giveHint(learner, input);
    } catch (error) {
      return { error: error instanceof Error && error.name === "DailyLimitError" ? "daily_limit" : "not_available" };
    }
  },
});
