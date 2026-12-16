import type { DocLink } from "@pylab/curriculum";

/** The item the tutor panel is open on, as the browser has it (never its solution or hidden tests). */
export type TutorContextItem = {
  readonly id: string;
  readonly kind: string;
  readonly prompt: { readonly en: string; readonly it: string };
};

/**
 * What the agent is told with each free question in the tutor panel: the lesson, the item, the official docs links of
 * the lesson (from the registry, in the learner's language: the only links it may give) and the learner's code.
 * Never the solution. The server's check on the answers (guardFreeAnswer in @pylab/services) reads the language and the
 * item from it, so keep "Answer in …" and "on item <id> (" as they are.
 */
export function tutorContext(
  lessonId: string,
  lang: "en" | "it",
  item: TutorContextItem | null,
  code: string,
  docs: readonly DocLink[] = [],
): string {
  const language = lang === "it" ? "Italian" : "English";
  return [
    `The learner is in lesson ${lessonId} of PyLab, with the tutor panel open. Answer in ${language}.`,
    item
      ? `They are on item ${item.id} (${item.kind}): "${item.prompt[lang]}".`
      : "They are reading the lesson's concept.",
    docs.length > 0
      ? `Official docs to cite when they help, URL exactly as written, no other links: ${docs.map((doc) => `${doc.label} ${doc.url}`).join("; ")}.`
      : "",
    code ? `Their code so far:\n${code}` : "",
    "Do not give the solution or write the line they need: point the way.",
  ]
    .filter(Boolean)
    .join("\n");
}
