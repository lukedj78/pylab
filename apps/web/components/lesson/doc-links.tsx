import { type DocRef, docUrl } from "@pylab/curriculum";
import { useTranslations } from "next-intl";

/**
 * "Approfondisci": up to three official references for what the lesson teaches, in the learner's language (the Italian
 * docs when the interface is Italian). Shown on the concept page and under every exercise of the lesson.
 */
export function DocLinks({ refs, lang }: { refs: readonly DocRef[]; lang: "en" | "it" }) {
  const t = useTranslations("Lesson");
  const links = [
    ...new Map(
      refs.map((docRef) => [docUrl(docRef, lang), { url: docUrl(docRef, lang), label: docRef.label[lang] }]),
    ).values(),
  ].slice(0, 3);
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
