import { getReviewSession } from "@pylab/services";
import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { ReviewRun } from "@/components/review/review-run";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Icon } from "@/components/ui/icon";
import { requireCaller } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Review");
  return { title: t("title") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The review (board C6, `/app/review`): the cards FSRS says are due, one at a time, at most five in about two minutes
 * (PRD US-11). It opens the session: Today's "Continue the lesson" comes here first when cards are due, and the end
 * of the review goes on with the lesson. Nothing due: C6-empty, with when the next cards come.
 */
export default async function ReviewPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === "it" ? "it" : "en";
  const caller = await requireCaller("/app/review");
  const [t, format, session] = await Promise.all([
    getTranslations("Review"),
    getFormatter(),
    getReviewSession({ userId: caller.userId }),
  ]);
  const continueHref = session.continueTo ? `/app/lesson/${session.continueTo}` : "/app";
  const continueLabel = session.continueTo ? t("continueLesson") : t("backToday");

  if (session.cards.length > 0) {
    return <ReviewRun cards={session.cards} lang={lang} continueHref={continueHref} continueLabel={continueLabel} />;
  }

  const upcoming = session.upcoming;
  const body =
    session.totalCards === 0
      ? t("noCardsBody")
      : !upcoming
        ? t("emptyBody")
        : upcoming.tomorrow
          ? t("emptyTomorrow", { count: upcoming.cards })
          : t("emptyOn", {
              count: upcoming.cards,
              date: format.dateTime(new Date(`${upcoming.day}T12:00:00Z`), {
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              }),
            });
  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-4 px-(--page-gutter) py-10">
      <h1 className="m-0 font-heading text-heading">{t("title")}</h1>
      <Card className="border-dashed" data-testid="review-empty">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Icon name="check" />
            </EmptyMedia>
            {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
            <EmptyTitle render={<h2 />}>{session.totalCards === 0 ? t("noCardsTitle") : t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{body}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <LinkButton href={continueHref} variant="brand" data-testid="review-continue">
              {continueLabel}
            </LinkButton>
          </EmptyContent>
        </Empty>
      </Card>
    </main>
  );
}
