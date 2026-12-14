import { getMilestoneBoard, markMilestonesSeen } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MilestonesBoard } from "@/components/milestones/milestones-board";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { requireCaller } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Milestones");
  return { title: t("page.title") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The milestones (board G3, `/app/milestones`): every milestone with what earned it or how to earn it, and the last 13
 * weeks. Standalone until the Path page (#21) adds the tab bar. Looking at the page takes the "new" mark away.
 */
export default async function MilestonesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === "it" ? "it" : "en";
  const caller = await requireCaller("/app/milestones");
  const t = await getTranslations("Milestones");
  const learner = { userId: caller.userId };
  const board = await getMilestoneBoard(learner);
  const unseen = board.milestones.filter((entry) => entry.isNew).map((entry) => entry.key);
  // The page still shows them as new this once; the next visit does not.
  if (unseen.length > 0) await markMilestonesSeen(learner, unseen).catch(() => undefined);
  return (
    <main className="mx-auto flex max-w-[1180px] flex-col gap-6 px-(--page-gutter) py-10 max-md:py-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/app"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground no-underline hover:text-foreground"
        >
          <Icon name="arrow-left" />
          {t("page.back")}
        </Link>
        <h1 className="m-0 font-heading text-heading-lg">{t("page.title")}</h1>
      </div>
      <MilestonesBoard board={board} lang={lang} />
    </main>
  );
}
