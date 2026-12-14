import type { ClientItem } from "@pylab/services";
import type { usePython } from "./use-python";

export type Lang = "en" | "it";

/** What the tutor is asked to do when the page opens it: explain an error, or give the next hint. */
export type TutorRequest =
  | {
      kind: "explain";
      itemId: string | null;
      code: string;
      error: { type: string; message: string; line: number | null; traceback: string };
    }
  | { kind: "hint"; itemId: string; code: string };

/** What every page of the lesson shares: Python, the network, the mode and the hooks back to the flow. */
export type LessonContext = {
  lessonId: string;
  /** The person signed in: offline checks are queued under their id. */
  learnerId: string;
  lang: Lang;
  python: ReturnType<typeof usePython>;
  online: boolean;
  /** Python could not start in the browser and the learner chose to run on the server (X7). */
  serverMode: boolean;
  onSessionLost: () => void;
  onResolved: (itemId: string) => void;
  /** Milestones the last answer earned, to be told once, quietly. */
  onMilestones: (keys: readonly string[]) => void;
  onSolutionShown: (itemId: string) => void;
  askTutor: (request: TutorRequest) => void;
};

export type CodeClientItem = Extract<ClientItem, { kind: "code_exercise" | "fix_bug" | "complete_line" }>;
export type ClosedClientItem = Extract<ClientItem, { kind: "multiple_choice" | "predict_output" }>;
