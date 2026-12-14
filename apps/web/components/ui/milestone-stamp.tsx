import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/cn";

type StampState = "earned" | "progress" | "todo";

/**
 * PyLab primitive (DESIGN.md "kit gap: Stamp"): to be promoted into the ui-agent kit, as the Code Editor was (#10).
 *
 * One milestone: a rounded tile with a stroke icon, the title and a line on how to earn it. Earned: green wash, a small
 * check and the date in mono. In progress: a neutral tile and a slim Iron bar with `3/5`. Not earned: a dashed tile.
 * Nothing is hidden or locked, and cyan is never used. It holds no words of its own: the caller passes them.
 */
export function MilestoneStamp({
  icon,
  title,
  description,
  state,
  stateLabel,
  date,
  progress,
  size = "default",
  className,
}: {
  icon: IconName;
  title: string;
  /** The "how to earn it" line; leave it out for the compact form (Today's card). */
  description?: string;
  state: StampState;
  /** The state in words for a screen reader ("earned", "in progress", "not yet"). */
  stateLabel?: string;
  /** The earned date, already formatted (with "New ·" in front when it is new). */
  date?: ReactNode;
  progress?: { done: number; total: number };
  size?: "default" | "sm";
  className?: string;
}) {
  const earned = state === "earned";
  return (
    <div className={cn("flex gap-3.5", size === "sm" && "items-center gap-3", className)}>
      <span
        aria-hidden
        className={cn(
          "relative grid shrink-0 place-items-center rounded-(--radius-sm) [--icon-size:20px]",
          size === "sm" ? "size-10" : "size-11",
          earned && "bg-(--success-soft) text-success",
          state === "progress" && "bg-track text-muted-foreground",
          state === "todo" && "border border-dashed border-halo text-muted-foreground",
        )}
      >
        <Icon name={icon} />
        {earned && size === "default" ? (
          <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-success text-success-foreground ring-2 ring-card [--icon-size:10px]">
            <Icon name="check" />
          </span>
        ) : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cn("m-0 font-label", size === "sm" && "truncate")}>
          {title}
          {stateLabel ? <span className="sr-only"> · {stateLabel}</span> : null}
        </p>
        {description ? <p className="m-0 text-sm text-muted-foreground">{description}</p> : null}
        {earned && date ? <p className="m-0 font-mono text-caption text-success uppercase">{date}</p> : null}
        {state === "progress" && progress ? (
          <div className="flex items-center gap-2.5">
            <Progress
              value={(progress.done / progress.total) * 100}
              aria-label={title}
              className="flex-1 [--progress-thickness:6px] [--tint-fill:var(--muted-foreground)]"
            />
            <span className="font-mono text-caption text-muted-foreground">
              {progress.done}/{progress.total}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
