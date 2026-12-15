import { aiCall } from "@pylab/agent-kit";
import { ASSESSOR_INSTRUCTIONS } from "@pylab/exam";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { RubricAssessor } from "./exam-rubric.ts";

/**
 * The assessor as the services ask it after a hand-in (#166): the same instructions as the eve subagent
 * (`ASSESSOR_INSTRUCTIONS`), the same message and draft schema as its workflow tool, on the ModelRouter's `assess`
 * model at the effort of `code_review_final` (Sonnet at high effort by default), one `[ai-spend]` line per call for the
 * person whose project it is. Called straight, not through a model turn of the tutor: nothing in a chat can start or
 * steer it, and the hand-in starts it without waiting for anyone.
 *
 * A call has `ASSESSOR_TIMEOUT_MS`; past it, or when the provider fails, it throws and the try is stored as not
 * answered. A reply that is not an object of the schema is handed on as it is, so the checks refuse it as `schema`.
 */
export const ASSESSOR_TIMEOUT_MS = 120_000;

export const modelRubricAssessor: RubricAssessor = async (call) => {
  const settings = aiCall("code_review_final", { userId: call.userId });
  try {
    const result = await generateText({
      model: settings.model,
      output: Output.object({ schema: call.outputSchema }),
      maxOutputTokens: settings.maxOutputTokens,
      providerOptions: settings.providerOptions,
      instructions: settings.system(ASSESSOR_INSTRUCTIONS),
      prompt: call.message,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(ASSESSOR_TIMEOUT_MS),
    });
    return result.output;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) return { unreadable: error.text ?? null };
    throw error;
  }
};
