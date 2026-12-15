import { type AiCallOptions, type EveModelSelection, eveModelSelection } from "@pylab/agent-kit";
import { type TurnSession, turnLearner } from "./learner";

/**
 * The model of a turn, tagged for the spend ledger: its purpose and the person of the turn, taken from the session eve
 * authenticated, never from the model's input. The ledger keeps only an irreversible reference to them (#149); without
 * a PyLab session (`eve dev`, `eve eval`) the call is recorded without a person.
 */
export function turnModelSelection(
  purpose: "chat_turn" | "code_review" | "code_review_final",
  session: TurnSession,
  options: Omit<AiCallOptions, "userId"> = {},
): EveModelSelection {
  const learner = turnLearner(session);
  return eveModelSelection(purpose, { ...options, ...(learner ? { userId: learner.userId } : {}) });
}
