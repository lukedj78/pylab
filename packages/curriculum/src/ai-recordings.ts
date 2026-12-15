import type { Item } from "./types.ts";

/** Shorter lines say too little to be a leak (a blank, `else:`, a one-word input). */
const MIN_INPUT = 4;
const MIN_SOLUTION_LINE = 10;

/** Every string in a recording, keys included: words it matches on, texts, data, tool arguments. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value.toLowerCase());
  else if (Array.isArray(value)) for (const entry of value) strings(entry, out);
  else if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      out.push(key.toLowerCase());
      strings(entry, out);
    }
  }
  return out;
}

const lines = (text: string | undefined) =>
  (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * What an exercise's recorded responses (#231) would give away, as a list of short reasons; empty when they are safe
 * to publish. Recordings are public (the browser runs them), so none of their strings may contain a hidden test's
 * input or a line of the reference solution that the starter code does not already show. The model's answers
 * themselves are public by design: the learner sees them on every run.
 */
export function aiRecordingLeaks(item: Item): string[] {
  if (item.kind === "multiple_choice" || item.kind === "predict_output" || !item.ai?.length) return [];
  const published = strings(item.ai);
  const shows = (secret: string) => published.some((text) => text.includes(secret.toLowerCase()));
  const leaks: string[] = [];
  for (const test of item.tests) {
    if (!test.hidden) continue;
    for (const line of lines(test.stdin)) {
      if (line.length >= MIN_INPUT && shows(line)) leaks.push(`the input of hidden test ${test.name}`);
    }
  }
  const starter = item.kind === "code_exercise" ? item.starter : item.kind === "fix_bug" ? item.code : item.template;
  const given = new Set(lines(starter));
  for (const line of lines(item.solution)) {
    if (line.length >= MIN_SOLUTION_LINE && !line.startsWith("#") && !given.has(line) && shows(line)) {
      leaks.push("a line of the reference solution");
    }
  }
  return [...new Set(leaks)];
}
