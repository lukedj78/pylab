import type { Localized } from "./types.ts";

/**
 * Writes Python inside TypeScript: strips the first and last line breaks and the indentation common to every line,
 * so code reads naturally in the source files.
 */
export function py(strings: TemplateStringsArray, ...values: readonly unknown[]): string {
  const raw = strings.reduce((out, part, i) => out + part + (i < values.length ? String(values[i]) : ""), "");
  const lines = raw
    .replace(/^\n/, "")
    .replace(/\n[ \t]*$/, "")
    .split("\n");
  const indents = lines.filter((line) => line.trim() !== "").map((line) => /^ */.exec(line)?.[0].length ?? 0);
  const common = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map((line) => line.slice(common)).join("\n");
}

/** A text that is the same in both languages: code, numbers, program output. */
export function same(text: string): Localized {
  return { en: text, it: text };
}

/** The blank of a `complete_line` item. */
export const BLANK = "____";

/** The program a `complete_line` item runs: the blank line replaced by `line`, with the blank's indentation. */
export function fillTemplate(template: string, line: string): string {
  return template
    .split("\n")
    .map((row) => (row.trim() === BLANK ? row.slice(0, row.indexOf(BLANK)) + line : row))
    .join("\n");
}

/**
 * How the runner compares outputs (the sandbox must do the same): trailing spaces on each line and trailing empty
 * lines are ignored, nothing else.
 *
 * The other run convention: `input("prompt")` does not write its prompt to stdout, so a learner may write prompts
 * without breaking the tests.
 */
export function normalizeOutput(output: string): string {
  return output
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n+$/, "");
}
