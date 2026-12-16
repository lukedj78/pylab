import { type DocRef, docLinksOf, splitDocLinks } from "@pylab/curriculum";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/**
 * "Approfondisci": up to three official references for what the lesson teaches, in the learner's language (the Italian
 * docs when the interface is Italian). Shown on the concept page and under every exercise of the lesson.
 */
export function DocLinks({ refs, lang }: { refs: readonly DocRef[]; lang: "en" | "it" }) {
  const t = useTranslations("Lesson");
  const links = docLinksOf(refs, lang);
  if (links.length === 0) return null;
  return (
    <nav aria-label={t("docsTitle")} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-caption">
      <span className="font-label text-muted-foreground">{t("docsTitle")}</span>
      {links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          lang={lang}
          className="underline underline-offset-2"
        >
          {link.label}
          <span className="sr-only"> {t("docsNewTab")}</span>
        </a>
      ))}
    </nav>
  );
}

/** The tutor's text with its citations of the official docs (registry links only) as links that open in a new tab. */
export function TextWithDocLinks({ text, lang }: { text: string; lang: "en" | "it" }) {
  const t = useTranslations("Lesson");
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const part of splitDocLinks(text)) {
    if (typeof part === "string") {
      parts.push(part);
      offset += part.length;
      continue;
    }
    // A link's place in the text is its key: the parts of one text never move.
    parts.push(
      <a
        key={`${offset}:${part.url}`}
        href={part.url}
        target="_blank"
        rel="noopener noreferrer"
        lang={lang}
        className="underline underline-offset-2"
      >
        {part.label}
        <span className="sr-only"> {t("docsNewTab")}</span>
      </a>,
    );
    offset += 1;
  }
  return <>{parts}</>;
}
