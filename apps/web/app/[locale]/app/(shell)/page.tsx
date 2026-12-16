import { pathBands } from "@pylab/contracts";
import { pathMap } from "@pylab/paths";
import {
  getAiTrack,
  getExamCard,
  getMilestones,
  getPlacementOutcome,
  getTodayOverview,
  getTraining,
  loadCurriculum,
} from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AiContinueCard } from "@/components/today/ai-card";
import {
  ContinueCard,
  ExamCard,
  ExamPassedCard,
  LastResultCard,
  LevelTrail,
  MilestonesCard,
  ModuleMapCard,
  StartEmpty,
  WeekCard,
} from "@/components/today/today";
import { Link } from "@/i18n/navigation";
import { displayName } from "@/lib/display-name";
import { requireCaller } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Today");
  return { title: t("title") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * Today (board C1, `/app`): "Continue the lesson" in large, the level's modules, the current module's map and the
 * week. The lesson is chosen by @pylab/progress-policy; one primary action only. Once the AI branch is open, a compact
 * card under it leads back to the AI lesson, with a secondary button (N3b-B, #15).
 */
export default async function TodayPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === "it" ? "it" : "en";
  const caller = await requireCaller("/app");
  const t = await getTranslations("Today");
  const [overview, milestones, ai] = await Promise.all([
    getTodayOverview({ userId: caller.userId }),
    // The milestones are a bonus on Today: a failed read must not take the page down.
    getMilestones({ userId: caller.userId }).catch(() => []),
    // The AI branch (N3b-B) is a way back, not the session: a failed read leaves Today as it was.
    getAiTrack({ userId: caller.userId }).catch(() => null),
  ]);
  const firstName = displayName(caller).split(/\s+/)[0] ?? "";

  if (!overview.path || !overview.next) {
    // A test finished without "Start the path": its result is the way on, not a new test.
    const outcome = overview.path ? null : await getPlacementOutcome({ userId: caller.userId }, { locale });
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-(--page-gutter) py-12">
        <h1 className="m-0 font-heading text-heading-lg">{t("welcome")}</h1>
        <StartEmpty hasResult={Boolean(outcome && !outcome.retakeOpen)} />
      </main>
    );
  }

  const curriculum = await loadCurriculum();
  const map = pathMap(curriculum, overview.path, new Set(overview.completed));
  const current = overview.next.kind === "lesson" ? overview.next.place : null;
  const currentModule =
    map.modules.find((entry) => entry.module.id === current?.module.id) ?? map.modules.at(-1) ?? null;
  const last = overview.lastResult ? curriculum.getLesson(overview.lastResult.lessonId) : undefined;
  const { from } = pathBands(overview.path);
  // The path is finished: if the exam of this band is already passed, Today does not offer it again.
  const exam = overview.next.kind === "lesson" ? null : await getExamCard(caller, { locale });
  // After an exam not passed, the next session on the objectives missed is the one primary action (US-15).
  const training = exam?.kind === "retry" ? await getTraining(caller, { locale }) : null;
  const examPassed = exam?.kind === "passed" ? exam : null;

  return (
    <main className="mx-auto flex max-w-[1180px] flex-col gap-6 px-(--page-gutter) py-10 max-md:py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="m-0 font-heading text-heading-lg">{firstName ? t("hello", { name: firstName }) : t("title")}</h1>
        <Link href="/app/path" className="text-sm text-(--link)" data-testid="today-see-path">
          {t("seePath", { band: from })}
        </Link>
      </div>
      <LevelTrail map={map} band={from} lang={lang} examDone={examPassed !== null} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          {overview.next.kind === "lesson" && current ? (
            <ContinueCard
              lang={lang}
              place={current}
              started={overview.next.started}
              resumeStep={overview.next.resumeStep}
              reviewCards={overview.reviewCards}
            />
          ) : exam?.kind === "passed" ? (
            <ExamPassedCard band={exam.band} earned={exam.earned} completed={exam.completed} />
          ) : exam && exam.kind !== "none" && exam.kind !== "locked" ? (
            <ExamCard card={exam} next={training?.next ?? null} lang={lang} />
          ) : null}
          {ai ? <AiContinueCard ai={ai} lang={lang} now={new Date()} /> : null}
          <div className="grid gap-6 md:grid-cols-2">
            <WeekCard week={overview.week} history={overview.weekHistory} streak={overview.streakWeeks} lang={lang} />
            <MilestonesCard milestones={milestones} lang={lang} />
          </div>
          {overview.lastResult && last ? (
            <LastResultCard
              lessonId={overview.lastResult.lessonId}
              title={last.title[lang]}
              firstTry={overview.lastResult.firstTry}
              total={overview.lastResult.total}
            />
          ) : null}
        </div>
        {currentModule ? <ModuleMapCard module={currentModule} lang={lang} /> : null}
      </div>
    </main>
  );
}
