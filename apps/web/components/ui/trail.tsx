import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

type Status = "done" | "current" | "upcoming";

export type TrailLabels = {
  eyebrow: string;
  summary: string;
  list: string;
  exam: string;
  examSr: string;
  lesson: (position: number, of: number) => string;
  status: (status: Status) => string;
};

/**
 * PyLab primitive (DESIGN.md "kit gap: Trail"): to be promoted into the ui-agent kit, as the Code Editor was (#10).
 *
 * The level as a trail (Level Trail, board G1): a node per module, done in green with a tick, the current one ringed in
 * cyan with the line filled up to the lesson reached, the next ones in grey, and the exam as a dashed square at the
 * end. On a phone only the nodes show, with one line of caption for the module in progress. It holds no words of its
 * own and no hooks: Today (a server page) and the end of a module (a client page) both draw it with their `labels`.
 */
export function Trail({
  modules,
  lesson,
  labels,
  examDone = false,
}: {
  modules: readonly { id: string; title: string; status: Status; fill: number }[];
  /** The lesson reached in the module in progress, when there is one. */
  lesson: { position: number; of: number } | null;
  labels: TrailLabels;
  /** The exam is passed: its node is done. */
  examDone?: boolean;
}) {
  const current = modules.find((entry) => entry.status === "current");
  return (
    <Card size="sm" className="gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{labels.eyebrow}</p>
        <p className="m-0 text-sm text-muted-foreground">{labels.summary}</p>
      </div>
      <ol aria-label={labels.list} className="m-0 flex list-none items-start p-0">
        {modules.map((entry) => (
          <li key={entry.id} className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex items-center">
              <TrailNode status={entry.status} />
              <span aria-hidden className="mx-2 h-1 flex-1 overflow-hidden rounded-pill bg-track">
                <span
                  className={cn("block h-full", entry.status === "done" ? "bg-success" : "bg-brand")}
                  style={{ width: `${entry.fill}%` }}
                />
              </span>
            </span>
            <span
              aria-hidden
              className={cn(
                "truncate text-sm max-md:hidden",
                entry.status === "current" ? "font-label text-foreground" : "text-muted-foreground",
              )}
            >
              {entry.title}
            </span>
            <span className="sr-only">
              {entry.title} · {labels.status(entry.status)}
            </span>
            {entry.status === "current" && lesson ? (
              <span className="font-mono text-caption text-(--link) max-md:hidden">
                {labels.lesson(lesson.position, lesson.of)}
              </span>
            ) : null}
          </li>
        ))}
        <li className="flex flex-col gap-1.5">
          <span
            aria-hidden
            className={cn(
              "grid size-6 place-items-center rounded-(--radius-check) [--icon-size:14px]",
              examDone
                ? "bg-success text-success-foreground"
                : "border border-dashed border-halo text-muted-foreground",
            )}
            data-done={examDone ? "" : undefined}
          >
            <Icon name={examDone ? "check" : "flag"} />
          </span>
          <span aria-hidden className="text-sm text-muted-foreground max-md:hidden">
            {labels.exam}
          </span>
          <span className="sr-only">{labels.examSr}</span>
        </li>
      </ol>
      {current ? (
        <p className="m-0 hidden truncate text-sm max-md:block">
          <span className="font-label">{current.title}</span>
          {lesson ? (
            <span className="text-muted-foreground">
              {" · "}
              {labels.lesson(lesson.position, lesson.of)}
            </span>
          ) : null}
        </p>
      ) : null}
    </Card>
  );
}

function TrailNode({ status }: { status: Status }) {
  if (status === "done") {
    return (
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-full bg-success text-success-foreground [--icon-size:14px]"
      >
        <Icon name="check" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn("size-6 shrink-0 rounded-full border-2", status === "current" ? "border-brand" : "border-halo")}
    />
  );
}
