/** The exams' tracks as the pages know them: a band's exam on the Python ladder, or the AI track's (#20). */
export type ExamTrack = "python" | "ai";

/** Where a track's exam lives: E1 at the base, E2 at `/run`, E3–E4 at `/result`. */
export function examBase(track: ExamTrack): "/app/exam" | "/app/ai/exam" {
  return track === "ai" ? "/app/ai/exam" : "/app/exam";
}
