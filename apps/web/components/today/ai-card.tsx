import type { AiTrackOverview } from "@pylab/services";
import { getFormatter, getTranslations } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";

type Lang = "en" | "it";

/**
 * Today's way back to the AI branch (board N3b-B, #15): under "Continue the lesson", a compact card with the AI lesson
 * in progress and a secondary "Continue AI" button, so "Continue the lesson" stays the view's one primary action. Only
 * once the branch is open and has a lesson to do: closed, waiting for lessons or completed, there is no card. A branch
 * never started invites to start its first module instead.
 */
export async function AiContinueCard({ ai, lang, now }: { ai: AiTrackOverview; lang: Lang; now: Date }) {
  if (ai.state.kind !== "open") return null;
  const t = await getTranslations("Today.ai");
  if (ai.state.next.kind === "exam")
    return <AiExamCard eyebrow={t("examEyebrow")} title={t("examTitle")} cta={t("examOpen")} />;
  if (ai.state.next.kind !== "lesson") return null;
  const format = await getFormatter();
  const { place } = ai.state.next;
  const code = place.module.id.toUpperCase();
  // Opened once (or worked on): the card continues the branch rather than inviting to start it.
  const started = ai.opened || ai.lastActivityAt !== null;
  const details = [
    t("lesson", { position: place.position, of: place.of }),
    ...(ai.lastActivityAt ? [t("last", { when: format.relativeTime(ai.lastActivityAt, now) })] : []),
  ];
  return (
    <section
      aria-labelledby="today-ai-title"
      data-testid="today-ai"
      data-started={started}
      className="flex items-center gap-4 rounded-xl border border-violet bg-violet-soft px-5 py-4 max-sm:flex-wrap"
    >
      <span aria-hidden className="size-6 flex-none rounded-full border-[3px] border-violet bg-card" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="m-0 font-mono text-[11px] font-medium tracking-[0.1em] text-violet uppercase">
          {t("eyebrow", { module: code })}
        </p>
        <h2 id="today-ai-title" className="m-0 text-[16px] leading-[1.4] font-bold">
          {place.module.title[lang]}{" "}
          <span className="text-sm font-normal text-muted-foreground">· {details.join(" · ")}</span>
        </h2>
      </div>
      <LinkButton
        href={`/app/lesson/${place.step.id}`}
        variant="secondary"
        size="lg"
        className="border-violet no-underline max-sm:w-full"
        data-testid="today-ai-continue"
      >
        {started ? t("continue") : place.moduleIndex === 0 ? t("startFirst") : t("start", { module: code })}
      </LinkButton>
    </section>
  );
}

/** A1–A4 done (#20): the card leads to the AI exam instead, still a secondary button under the day's lesson. */
function AiExamCard({ eyebrow, title, cta }: { eyebrow: string; title: string; cta: string }) {
  return (
    <section
      aria-labelledby="today-ai-title"
      data-testid="today-ai"
      data-next="exam"
      className="flex items-center gap-4 rounded-xl border border-violet bg-violet-soft px-5 py-4 max-sm:flex-wrap"
    >
      <span aria-hidden className="size-6 flex-none rounded-full border-[3px] border-dashed border-violet bg-card" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="m-0 font-mono text-[11px] font-medium tracking-[0.1em] text-violet uppercase">{eyebrow}</p>
        <h2 id="today-ai-title" className="m-0 text-[16px] leading-[1.4] font-bold">
          {title}
        </h2>
      </div>
      <LinkButton
        href="/app/ai/exam"
        variant="secondary"
        size="lg"
        className="border-violet no-underline max-sm:w-full"
        data-testid="today-ai-exam"
      >
        {cta}
      </LinkButton>
    </section>
  );
}
