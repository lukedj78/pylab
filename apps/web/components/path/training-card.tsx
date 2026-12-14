import type { Training } from "@pylab/services";
import { getTranslations } from "next-intl/server";
import { StatusRing } from "@/components/path/path-modules";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * The path updated after an exam not passed (US-15, board E4's "added to your path"): the sessions on the objectives
 * missed, done ones in Pass Green, the next one marked, each opening the lesson that teaches its objective.
 */
export async function PathTrainingCard({ training, lang }: { training: Training; lang: "en" | "it" }) {
  const t = await getTranslations("Path");
  const focus = new Map(training.missed.map((objective) => [objective.id, objective.focus[lang]]));
  return (
    <Card size="sm" className="gap-3" data-testid="path-training">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-heading text-base">{t("trainingTitle")}</h2>
        <span className="font-mono text-caption text-muted-foreground">
          {training.sessions.filter((session) => session.done).length}/{training.sessions.length}
        </span>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {training.sessions.map((session) => {
          const status = session.done ? "done" : session === training.next ? "current" : "upcoming";
          return (
            <li
              key={session.number}
              aria-current={status === "current" ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-(--radius-sm) px-2.5 py-2 text-sm",
                status === "current" && "bg-selected",
              )}
              data-testid="path-training-session"
              data-status={status}
            >
              <StatusRing status={status} size="sm" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn(status === "current" && "font-label")}>
                  {t("trainingSession", { number: session.number, focus: focus.get(session.objective) ?? "" })}
                </span>
                <Link href={`/app/lesson/${session.step.id}`} className="w-fit text-caption text-(--link)">
                  {session.step.title[lang]}
                </Link>
              </span>
              {status === "current" ? (
                <span className="font-mono text-caption text-(--link)">{t("todayTag")}</span>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="m-0 text-sm text-muted-foreground">{t("trainingNote")}</p>
    </Card>
  );
}
