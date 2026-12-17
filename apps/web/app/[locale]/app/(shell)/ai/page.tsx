import { type Band, bandSchema } from "@pylab/contracts";
import { aiModuleSteps } from "@pylab/paths";
import { aiProjectCapEur, getAiTrack, getPathOverview, loadCurriculum, markAiIntroSeen } from "@pylab/services";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TrackMini, type TrackMiniRow, type TrackNodeKind } from "@/components/ui/track-rail";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AiOpening");
  return { title: t("title") };
}

type Props = { params: Promise<{ locale: string }> };

const eyebrow = "m-0 font-mono text-[11px] font-medium tracking-[0.1em] uppercase";
const rank = (band: Band | null | undefined) => (band ? bandSchema.options.indexOf(band) : -1);

/**
 * The opening screen of the AI branch (board N4, `/app/ai`, #16): shown once, from the P3 exam's result. Why the branch
 * opens, the graph with the branch drawn in, what the learner will learn, how it works (the final project's cap is the
 * admin's setting), and the two choices: start A1, or stay on Python for now. Either way the branch stays on Percorso.
 * Visiting it stores that the screen was seen, so the exam's result sends here only the first time.
 */
export default async function AiOpeningPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === "it" ? "it" : "en";
  const learner = await requireLearner("/app/ai");
  const ai = await getAiTrack(learner);
  if (ai.state.kind === "closed") return redirect({ href: "/app/path", locale: await getLocale() });
  const [t, tBands, format, curriculum, overview, cap] = await Promise.all([
    getTranslations("AiOpening"),
    getTranslations("PlacementResult.bands"),
    getFormatter(),
    loadCurriculum(),
    getPathOverview(learner),
    aiProjectCapEur(),
  ]);
  // Stored once the screen has what it shows: the exam's result sends here only until it was seen.
  await markAiIntroSeen(learner);

  const next = ai.state.kind === "open" ? ai.state.next : null;
  const start = next?.kind === "lesson" ? next.place : null;
  const firstModule = curriculum.aiModules[0];
  const startLabel = !start
    ? null
    : start.module.id === firstModule?.id && start.position === 1
      ? t("startA1")
      : t("start", { module: start.module.id.toUpperCase() });

  // The graph: P1–P5 on the left, the branch leaving P3 with A1–A5 and the exam on the right, as on Percorso.
  const earned = rank(overview.earnedBand);
  const bands = bandSchema.options;
  const fork = bands.indexOf("P3");
  const bandNode = (index: number): TrackNodeKind =>
    index < earned ? "done" : index === earned ? "current" : "upcoming";
  const line = (index: number) => (index < earned ? "done" : index === earned ? "current" : "upcoming");
  // Each module as Percorso shows it (the track's own map): in preparation, done, current or ahead.
  const statuses = ai.state.map.modules;
  const nodeOf = (index: number): TrackNodeKind => {
    const status = statuses[index]?.status;
    return status === "preparing"
      ? "preparing"
      : status === "done"
        ? "branch-done"
        : status === "current"
          ? "branch-current"
          : "branch-upcoming";
  };
  const branch: { code: string; label: string; node: TrackNodeKind }[] = [
    ...curriculum.aiModules.map((module, index) => ({
      code: module.id.toUpperCase(),
      label: t(`short.${module.id}` as "short.a1"),
      node: nodeOf(index),
    })),
    { code: "E", label: t("short.exam"), node: "exam" },
  ];
  const label = (code: string, name: string, current = false): ReactNode => (
    <span className={current ? "font-bold text-(--link)" : undefined}>
      <span className="font-mono text-[11px]">{code}</span> {name}
    </span>
  );
  const rows: TrackMiniRow[] = [];
  for (let index = 0; index <= fork; index++) {
    rows.push({
      key: bands[index] as string,
      left: label(bands[index] as string, tBands(bands[index] as Band), index === earned),
      main: [index > 0 ? line(index) : null, line(index + 1)],
      mainNode: bandNode(index),
    });
  }
  // After the fork the two tracks interleave: P4, A1, P5, A2, then the rest of the branch.
  const after = bands.slice(fork + 1);
  branch.forEach((entry, i) => {
    const bandIndex = fork + 1 + i;
    const band = after[i];
    if (band) {
      rows.push({
        key: band,
        left: label(band, tBands(band), bandIndex === earned),
        main: [line(bandIndex), bandIndex < bands.length - 1 ? line(bandIndex + 1) : null],
        mainNode: bandNode(bandIndex),
      });
    }
    const more = bandIndex + 1 < bands.length;
    rows.push({
      key: entry.code,
      right: label(entry.code, entry.label),
      main: more ? [line(bandIndex + 1), line(bandIndex + 1)] : [null, null],
      branchNode: entry.node,
    });
  });

  const capText = format.number(cap, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(cap) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const bold = { b: (chunks: ReactNode) => <b>{chunks}</b> };
  const firstLesson = firstModule ? aiModuleSteps(firstModule)[0] : undefined;
  const startHref = start ? `/app/lesson/${start.step.id}` : firstLesson ? `/app/lesson/${firstLesson.id}` : null;

  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-6 px-(--page-gutter) py-12 max-md:py-6">
      <section className="flex items-center gap-7 rounded-2xl border border-violet bg-card p-8 max-md:flex-col max-md:items-stretch max-md:p-5">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <p className={`${eyebrow} text-violet`}>{t("eyebrow")}</p>
          <h1 className="m-0 text-[36px] leading-[1.2] font-bold tracking-[-0.02em] text-balance max-md:text-[28px]">
            {t("heading")}
          </h1>
          <p className="m-0 text-body text-muted-foreground">{t("why")}</p>
        </div>
        <figure
          className="m-0 flex-none self-start rounded-xl border border-border-muted bg-page p-4 max-md:self-stretch"
          data-testid="ai-opening-graph"
        >
          <TrackMini
            rows={rows}
            forkRow={fork}
            className="w-[280px] max-md:mx-auto max-md:w-full max-md:max-w-[320px]"
          />
          <figcaption className="sr-only">{t("graph")}</figcaption>
        </figure>
      </section>

      <div className="grid items-start gap-6 md:grid-cols-2">
        <Card className="gap-2 p-8 max-md:p-5">
          <h2 className={`${eyebrow} text-muted-foreground`}>{t("learnTitle")}</h2>
          <ul className="m-0 list-none p-0" data-testid="ai-opening-modules">
            {curriculum.aiModules.map((module, index) => (
              <li
                key={module.id}
                className={`flex items-start gap-3 py-2.5 ${index > 0 ? "border-t border-border-muted" : ""}`}
              >
                <span className="w-7 flex-none pt-0.5 font-mono text-[13px] font-bold text-violet">
                  {module.id.toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 flex flex-wrap items-center gap-2 text-[15px] leading-[1.3] font-bold">
                    {module.title[lang]}
                    {module.optional ? (
                      <Badge variant="outline" shape="square" className="font-mono">
                        {t("optional")}
                      </Badge>
                    ) : null}
                  </p>
                  <p className="m-0 mt-0.5 text-sm text-muted-foreground">{module.summary[lang]}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="gap-3.5 p-8 max-md:p-5">
          <h2 className={`${eyebrow} text-muted-foreground`}>{t("howTitle")}</h2>
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm leading-normal">
            {(["how1", "how2", "how3"] as const).map((key, index) => (
              <li key={key} className="flex gap-2.5" data-testid={`ai-opening-${key}`}>
                <span aria-hidden className="flex-none font-bold text-violet">
                  {index + 1}
                </span>
                <span>{t.rich(key, { ...bold, cap: capText })}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 max-md:flex-col max-md:items-stretch">
        {startHref && startLabel ? (
          <LinkButton
            href={startHref}
            variant="brand"
            size="lg"
            className="no-underline"
            data-testid="ai-opening-start"
          >
            {startLabel}
          </LinkButton>
        ) : (
          <LinkButton href="/app/path" variant="brand" size="lg" className="no-underline" data-testid="ai-opening-path">
            {t("toPath")}
          </LinkButton>
        )}
        <LinkButton href="/app" variant="secondary" size="lg" className="no-underline" data-testid="ai-opening-stay">
          {t("stay")}
        </LinkButton>
        <span className="text-sm text-muted-foreground">{t("stayNote")}</span>
      </div>
    </main>
  );
}
