import type { MilestoneBoard, MilestoneView } from "@pylab/services";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { MilestoneStamp } from "@/components/ui/milestone-stamp";
import { WeekHistory } from "@/components/ui/week-history";
import { cn } from "@/lib/cn";
import { MILESTONE_ICON } from "./milestone-icon";
import { milestoneParts } from "./milestone-text";

type Lang = "en" | "it";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";
const GROUPS = ["learn", "method", "constancy"] as const;

/** The milestones page (board G3): the count, the three groups of stamps, and the last 13 weeks. */
export async function MilestonesBoard({ board, lang }: { board: MilestoneBoard; lang: Lang }) {
  const t = await getTranslations("Milestones");
  const { milestones } = board;
  const earned = milestones.filter((entry) => entry.state === "earned").length;
  const closest = milestones
    .filter((entry) => entry.state === "progress" && entry.progress)
    .sort(
      (a, b) =>
        (b.progress ? b.progress.done / b.progress.total : 0) - (a.progress ? a.progress.done / a.progress.total : 0),
    )[0];
  const name = async (entry: MilestoneView) => {
    const { id, band } = milestoneParts(entry.key);
    return t(`names.${id}` as "names.first-run", { band: band ?? "" });
  };
  return (
    <div className="flex flex-col gap-6">
      <Card className="gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="m-0 flex items-baseline gap-2.5">
            <span className="font-heading text-heading-lg">{earned}</span>
            <span className="text-muted-foreground">{t("page.summary", { total: milestones.length })}</span>
          </p>
          <p className="m-0 text-sm text-muted-foreground">
            {closest?.progress
              ? t("page.closest", {
                  name: await name(closest),
                  done: closest.progress.done,
                  total: closest.progress.total,
                })
              : earned === milestones.length
                ? t("page.all")
                : null}
          </p>
        </div>
        <ol aria-hidden className="m-0 grid list-none grid-flow-col auto-cols-fr gap-1.5 p-0">
          {milestones.map((entry, index) => (
            <li key={entry.key} className={cn("h-1.5 rounded-pill", index < earned ? "bg-success" : "bg-track")} />
          ))}
        </ol>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {GROUPS.map((group) => (
          <Card key={group} className="h-fit gap-1" aria-labelledby={`group-${group}`} role="group">
            <h2 id={`group-${group}`} className={cn(eyebrow, "border-b border-halo pb-3")}>
              {t(`groups.${group}`)}
            </h2>
            <ul className="m-0 flex list-none flex-col p-0">
              {milestones
                .filter((entry) => entry.group === group)
                .map((entry) => (
                  <li key={entry.key} className="border-b border-halo py-3.5 last:border-b-0 last:pb-1">
                    <Stamp entry={entry} lang={lang} />
                  </li>
                ))}
            </ul>
          </Card>
        ))}
      </div>

      <Weeks board={board} lang={lang} />
    </div>
  );
}

async function Stamp({ entry, lang }: { entry: MilestoneView; lang: Lang }) {
  const t = await getTranslations("Milestones");
  const { id, band } = milestoneParts(entry.key);
  const date = new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Rome",
  });
  const values = { band: band ?? "" };
  return (
    <MilestoneStamp
      icon={MILESTONE_ICON[id] ?? "check"}
      title={t(`names.${id}` as "names.first-run", values)}
      description={t(`howTo.${id}` as "howTo.first-run", values)}
      state={entry.state}
      stateLabel={
        entry.state === "earned"
          ? t("stamp.stateEarned")
          : entry.state === "progress"
            ? t("stamp.stateProgress")
            : t("stamp.stateTodo")
      }
      date={entry.earnedAt ? `${entry.isNew ? `${t("stamp.new")} · ` : ""}${date.format(entry.earnedAt)}` : undefined}
      progress={entry.progress ?? undefined}
    />
  );
}

async function Weeks({ board, lang }: { board: MilestoneBoard; lang: Lang }) {
  const t = await getTranslations("Milestones");
  const date = new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const states = ["met", "partial", "none", "current"] as const;
  return (
    <Card className="gap-4">
      <h2 id="milestones-weeks" className={eyebrow}>
        {t("weeks.title")}
      </h2>
      <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3">
        {[
          { value: board.streakWeeks, label: t("weeks.streak") },
          { value: board.recordWeeks, label: t("weeks.record") },
          { value: board.totalSessions, label: t("weeks.total") },
        ].map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse gap-0.5">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="m-0 font-heading text-heading-lg">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <WeekHistory
        aria-labelledby="milestones-weeks"
        size="md"
        weeks={board.weeks.map((week) => ({
          key: week.start,
          state: week.state,
          label: `${t("weeks.week", { date: date.format(new Date(`${week.start}T12:00:00Z`)), days: week.practisedDays })} · ${t(`weeks.${week.state}`)}`,
        }))}
        legend={states.map((state) => ({ state, label: t(`weeks.${state}`) }))}
      />
      <p className="m-0 text-sm text-muted-foreground">{t("weeks.note")}</p>
    </Card>
  );
}
