"use client";

import type { AiRecording } from "@pylab/contracts";
import type { PythonError, RunResult } from "@pylab/sandbox";
import { runOnServerAction } from "@/app/[locale]/app/lesson/[id]/actions";
import type { OutputLine } from "@/components/ui/output-console";
import type { LessonContext } from "./types";

export type RunView = {
  lines: OutputLine[];
  error: PythonError | null;
  /** "timeout" | "memory" | "crashed" when the run did not finish, else null. */
  stopped: string | null;
};

let counter = 0;
const linesOf = (text: string, stream: "stdout" | "stderr"): OutputLine[] =>
  text
    .replace(/\n$/, "")
    .split("\n")
    .filter((line, _index, all) => line !== "" || all.length > 1)
    .map((line) => ({ id: String(++counter), stream, text: line }));

/** A run's output for the console: stdout, then stderr. */
export function viewOf(result: Pick<RunResult, "stdout" | "status" | "error"> & { stderr?: string }): RunView {
  return {
    lines: [...linesOf(result.stdout, "stdout"), ...(result.stderr ? linesOf(result.stderr, "stderr") : [])],
    error: result.error,
    stopped: result.status === "ok" || result.status === "error" ? null : result.status,
  };
}

/** "Run": the learner's code once, with the example's or the first visible test's input, in the browser or the server. */
export async function runCode(
  context: LessonContext,
  code: string,
  stdin?: string,
  /** The simulated model's recorded responses, for code that calls `pylab_ai` (#231). */
  ai?: readonly AiRecording[],
): Promise<RunView | "session" | "limit" | "failed"> {
  const recordings = ai?.length ? [...ai] : undefined;
  if (context.serverMode) {
    const result = await runOnServerAction(code, stdin, recordings);
    if (!result.ok) return result.error === "session" ? "session" : result.error === "limit" ? "limit" : "failed";
    return viewOf(result.value);
  }
  try {
    return viewOf(await context.python.run({ code, stdin, ai: recordings }));
  } catch {
    return "failed";
  }
}
