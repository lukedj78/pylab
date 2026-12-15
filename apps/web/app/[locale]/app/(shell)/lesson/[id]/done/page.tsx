import { getLessonDone, PracticeError } from "@pylab/services";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LessonDoneScreen } from "@/components/lesson/lesson-done";
import { LessonDoneToasts } from "@/components/lesson/lesson-done-toasts";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ earned?: string }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "LessonDone" });
  return { title: t("metaTitle") };
}

/**
 * The end of a lesson (board C5, `/app/lesson/[id]/done`). A lesson not finished yet, or a mini-project (its end is the
 * module's, in the lesson itself), goes back to the lesson. The `session_completed` event is fired where the lesson
 * is completed (once), so opening this page again never counts twice.
 */
export default async function LessonDonePage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  const { earned } = await searchParams;
  setRequestLocale(locale);
  const learner = await requireLearner(`/app/lesson/${id}/done`);
  let done = null;
  try {
    done = await getLessonDone(learner, id);
  } catch (error) {
    if (error instanceof PracticeError && error.code === "not_found") notFound();
    throw error;
  }
  if (!done) return redirect({ href: `/app/lesson/${id}`, locale });
  return (
    <>
      <LessonDoneToasts earned={earned} />
      <LessonDoneScreen done={done} lang={locale === "it" ? "it" : "en"} />
    </>
  );
}
