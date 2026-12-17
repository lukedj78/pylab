import { getExamOutcome, getExamView } from "@pylab/services";
import { getLocale } from "next-intl/server";
import { ExamAssessing } from "@/components/exam/exam-assessing";
import { ExamRun } from "@/components/exam/exam-run";
import { redirect } from "@/i18n/navigation";
import { type ExamTrack, examBase } from "@/lib/exam-paths";
import { requireLearner } from "@/lib/session";

/** E2 of a track's exam: `/app/exam/run`, or `/app/ai/exam/run` for the AI track's (#20). */
export async function renderExamRun(locale: string, track: ExamTrack, itemId: string | undefined) {
  const base = examBase(track);
  const learner = await requireLearner(`${base}/run`);
  const view = await getExamView(learner, { locale, itemId, track });
  if (view.kind === "assessing") return <ExamAssessing assessment={view.assessment} track={track} />;
  if (view.kind === "none") {
    // Just finished (the last answer came from another tab): the result; otherwise E1.
    const outcome = await getExamOutcome(learner, { locale, track });
    const fresh = outcome && Date.now() - outcome.finishedAt.getTime() < 10 * 60_000;
    return redirect({ href: fresh ? `${base}/result` : base, locale: await getLocale() });
  }
  return <ExamRun key={view.item.id} view={view} lang={locale === "it" ? "it" : "en"} />;
}
