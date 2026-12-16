/**
 * The names of the content checks (#7), on their own so that a client component can list them without importing the
 * services: `checkContent` in content-check.ts runs them.
 */
export const CONTENT_CHECKS = [
  /** Every entry fits its schema and finds what it refers to (a draft, #8: the release its publish would make). */
  "valid_content",
  /** The reference solution passes every test, hidden ones included, with its `requires` and recorded responses. */
  "reference_passes",
  /** The starting code (starter, buggy program, template left blank) fails at least one test. */
  "start_fails",
  /** A fix_bug item changes one to four lines. */
  "small_fix",
  /** The key of a predict_output item is what the program prints, and no other option is. */
  "predicted_output",
  /** A lesson's example prints what the lesson says, and fails with the error it says. */
  "lesson_example",
  /**
   * Nothing is used before the lesson that introduces it (exams: before the end of their band), and no construct is
   * introduced twice.
   */
  "linear_path",
  /** The starter of an exercise with `requires` does not already use every required construct. */
  "requires_teeth",
  /** An exam exercise whose solution opens a file requires `open` and `with`. */
  "file_requires",
] as const;
export type ContentCheckName = (typeof CONTENT_CHECKS)[number];
