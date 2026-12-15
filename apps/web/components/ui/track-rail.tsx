import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

/** The colour of a half line: the Python line done (green), reached (cyan) or ahead (grey); the AI branch open or closed. */
export type TrackLine = "done" | "current" | "upcoming" | "branch" | "branch-closed";

/**
 * A node on a lane: on the Python line done, current or ahead; on the AI branch done, current or ahead, locked (the
 * branch is closed), in preparation (no lesson out yet); the exam at the end of the branch.
 */
export type TrackNodeKind =
  | "done"
  | "current"
  | "upcoming"
  | "branch-done"
  | "branch-current"
  | "branch-upcoming"
  | "locked"
  | "preparing"
  | "exam";

/** A lane's two halves in one row, top and bottom, so the line joins across rows of any height. */
export type TrackLane = readonly [top: TrackLine | null, bottom: TrackLine | null];

const SIZES = {
  // The phone's rail (N1 and N2 phone): the two lanes close together at the start of the row.
  sm: { width: 64, main: 14, branch: 46 },
  // The computer's rail (N1 and N2 desktop): between the Python column and the AI column.
  lg: { width: 144, main: 48, branch: 96 },
} as const;

const solid: Record<Exclude<TrackLine, "branch-closed">, string> = {
  done: "bg-success",
  current: "bg-brand",
  upcoming: "bg-border",
  branch: "bg-violet",
};

function Half({ tone, lane, half }: { tone: TrackLine; lane: number; half: "top" | "bottom" }) {
  return (
    <span
      className={cn(
        "absolute",
        half === "top" ? "top-0 bottom-1/2" : "top-1/2 bottom-0",
        tone === "branch-closed" ? "w-0 border-l-[3px] border-dashed border-violet/60" : cn("w-[3px]", solid[tone]),
      )}
      style={{ left: lane - 1.5 }}
    />
  );
}

function Node({ kind, lane }: { kind: TrackNodeKind; lane: number }) {
  return (
    <span
      className={cn(
        "absolute top-[calc(50%-14px)] z-[1] grid size-7 place-items-center rounded-full [--icon-size:14px]",
        kind === "done" && "bg-success text-success-foreground",
        kind === "current" && "border-[3px] border-brand bg-selected",
        kind === "upcoming" && "border-2 border-halo bg-card",
        kind === "branch-done" && "bg-violet text-violet-foreground",
        kind === "branch-current" && "border-[3px] border-violet bg-card shadow-[0_0_0_4px_var(--violet-soft)]",
        kind === "branch-upcoming" && "border-2 border-violet/50 bg-card",
        kind === "locked" && "border-2 border-dashed border-subtle-foreground bg-page text-muted-foreground",
        kind === "preparing" && "border-2 border-dashed border-violet/50 bg-card text-violet",
        kind === "exam" && "border-2 border-dashed border-muted-foreground bg-card text-muted-foreground",
      )}
      style={{ left: lane - 14 }}
    >
      {kind === "done" || kind === "branch-done" ? <Icon name="check" /> : null}
      {kind === "locked" ? <Icon name="lock" /> : null}
      {kind === "preparing" ? <Icon name="clock" /> : null}
      {kind === "exam" ? <Icon name="flag" /> : null}
    </span>
  );
}

/**
 * PyLab primitive (DESIGN.md "kit gap: Track Rail"), drawn after the home's level graph (H1): to be promoted into the
 * ui-agent kit with it.
 *
 * One row's slice of a two-track graph in the GitHub style (boards N1, N2): the Python line (left lane) and the AI
 * branch (right lane), each drawn as a top half and a bottom half so the lines join across rows, a node on either
 * lane, and the elbow where the branch leaves the Python line. Drawing only: it is hidden from assistive technology,
 * and the row's content says what each node is and its state, in words.
 */
export function TrackRail({
  size = "lg",
  main = [null, null],
  branch = [null, null],
  mainNode,
  branchNode,
  fork,
  className,
}: {
  size?: keyof typeof SIZES;
  main?: TrackLane;
  branch?: TrackLane;
  mainNode?: TrackNodeKind;
  branchNode?: TrackNodeKind;
  /** The branch leaves the Python line in this row: drawn solid once open, dashed while closed. */
  fork?: "open" | "closed";
  className?: string;
}) {
  const lanes = SIZES[size];
  return (
    <div
      aria-hidden
      className={cn("relative flex-none self-stretch", className)}
      style={{ width: lanes.width } as CSSProperties}
    >
      {main[0] ? <Half tone={main[0]} lane={lanes.main} half="top" /> : null}
      {main[1] ? <Half tone={main[1]} lane={lanes.main} half="bottom" /> : null}
      {branch[0] ? <Half tone={branch[0]} lane={lanes.branch} half="top" /> : null}
      {branch[1] ? <Half tone={branch[1]} lane={lanes.branch} half="bottom" /> : null}
      {fork ? (
        <span
          className={cn(
            "absolute top-[calc(50%-1.5px)] bottom-0 rounded-tr-[14px] border-t-[3px] border-r-[3px]",
            fork === "open" ? "border-violet" : "border-dashed border-violet/60",
          )}
          style={{ left: lanes.main, width: lanes.branch - lanes.main + 1.5 }}
        />
      ) : null}
      {mainNode ? <Node kind={mainNode} lane={lanes.main} /> : null}
      {branchNode ? <Node kind={branchNode} lane={lanes.branch} /> : null}
    </div>
  );
}
