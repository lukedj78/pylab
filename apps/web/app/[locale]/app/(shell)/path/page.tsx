import { type Band, type LearningPath, pathBands } from "@pylab/contracts";
import { isProject, pathMap } from "@pylab/paths";
import { getPathOverview, getPlacementOutcome, pathChoices } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChangePathDialog } from "@/components/path/change-path-dialog";
import { type PathModuleRow, PathModules, StatusRing } from "@/components/path/path-modules";
import { LinkButton } from "@/components/pylab/link-button";
import { StartEmptyActions } from "@/components/today/start-empty-actions";
import { Card } from "@/components/ui/card";
import { requireLearner } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Path");
  return { title: t("title") };
}

type Props = { params: Promise<{ locale: string }> };

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * The Path page (board D1, `/app/path`): the level's modules with their status, the current one open on its lessons,
 * and the exam at the end. Linear but visible: any lesson already done opens again. "Change path" asks first (D2).
 * Before the placement test (or "Start from P1") there is no path yet: D1-empty.
 */
export default async function PathPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === "it" ? "it" : "en";
  const learner = await requireLearner("/app/path");
  const t = await getTranslations("Path");
  const tBands = await getTranslations("PlacementResult.bands");
  const overview = await getPathOverview(learner);

  if (!overview.path) {
    // A test finished without "Start the path": its result is the way on, not a new test (as on Today).
    const outcome = await getPlacementOutcome(learner, { locale });
    return (
      <main className="mx-auto flex w-full max-w-[752px] flex-col gap-5 px-(--page-gutter) py-12 max-md:py-6">
        <p className={eyebrow}>{t("eyebrow")}</p>
        <h1 className="m-0 font-heading text-heading-lg">{t("emptyTitle")}</h1>
        <Card className="items-center gap-4 border-dashed px-8 py-12 text-center" data-testid="path-empty">
          <span
            aria-hidden
            className="grid size-14 place-items-center rounded-(--radius-sm) bg-page font-mono text-xl text-(--link)"
          >
            P?
          </span>
          <h2 className="m-0 font-heading text-heading-sm">{t("emptyHeading")}</h2>
          <p className="m-0 max-w-md text-muted-foreground">{t("emptyText")}</p>
          <StartEmptyActions hasResult={Boolean(outcome && !outcome.retakeOpen)} />
        </Card>
      </main>
    );
  }

  const path: LearningPath = overview.path;
  const band: Band = pathBands(path).from;
  const map = pathMap(path, new Set(overview.completed));
  const modules: PathModuleRow[] = map.modules.map((entry) => {
    const lessons = entry.steps.filter(({ step }) => !isProject(step));
    return {
      id: entry.module.id,
      title: entry.module.title[lang],
      status: entry.status,
      lessons: lessons.length,
      lessonsDone: lessons.filter(({ status }) => status === "done").length,
      steps: entry.steps.map(({ step, status }) => ({
        id: step.id,
        title: step.title[lang],
        status,
        project: isProject(step),
      })),
    };
  });
  const choices = pathChoices().map(({ path: choice, ready }) => {
    const from = pathBands(choice).from;
    return {
      path: choice,
      label: t("bandName", { band: from, name: tBands(from) }),
      detail: choice === path ? t("currentPath") : ready ? t(`topics.${from}`) : t("soon"),
      ready,
    };
  });
  const examOpen = map.total > 0 && map.current === null;

  return (
    <main className="mx-auto flex w-full max-w-[752px] flex-col gap-4 px-(--page-gutter) py-12 max-md:py-6">
      <p className={eyebrow}>{t("eyebrow")}</p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="m-0 font-heading text-heading-lg max-md:text-heading-sm" data-testid="path-title">
          {t("bandName", { band, name: tBands(band) })}
        </h1>
        <ChangePathDialog current={path} choices={choices} />
      </div>
      <p className="m-0 mb-2 text-body text-muted-foreground">{t("lead", { topics: t(`topics.${band}`) })}</p>
      <PathModules modules={modules} />
      <Card size="sm" data-testid="path-exam" data-state={examOpen ? "ready" : "locked"}>
        <div className="flex flex-wrap items-center gap-4">
          <StatusRing status={examOpen ? "current" : "upcoming"} square />
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="m-0 font-heading text-base">{t("exam", { band })}</h2>
            <span className="text-sm text-muted-foreground">
              {examOpen ? t("examReady") : t("examLocked", { count: map.modules.length })}
            </span>
          </div>
          {examOpen ? (
            <LinkButton href="/app/exam" variant="brand" data-testid="path-exam-open">
              {t("examOpen")}
            </LinkButton>
          ) : null}
        </div>
      </Card>
    </main>
  );
}
