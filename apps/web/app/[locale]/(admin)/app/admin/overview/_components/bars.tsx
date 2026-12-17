"use client";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";

export type Bar = {
  key: string;
  label: string;
  /** 0 to 100. */
  value: number;
  /** The figure written beside the bar: the colour is never the only carrier of meaning. */
  text: string;
  /** Where the goal sits, 0 to 100, and what it says. */
  goal?: { value: number; text: string };
  tone?: "success" | "warning";
};

/**
 * Horizontal bars with their label and figure in text, and the goal as a mark and in words. A client component,
 * because the kit's Progress looks for its own track among the children it is given.
 */
export function Bars({ bars }: { bars: Bar[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {bars.map((bar) => (
        <li key={bar.key} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-foreground">{bar.label}</span>
            <span className="flex-none font-mono text-muted-foreground">
              {bar.text}
              {bar.goal ? ` · ${bar.goal.text}` : ""}
            </span>
          </div>
          <div className="relative">
            <Progress
              value={Math.min(100, Math.max(0, bar.value))}
              aria-label={bar.label}
              aria-valuetext={bar.goal ? `${bar.text}, ${bar.goal.text}` : bar.text}
              className={bar.tone ? `tone-${bar.tone} block` : "block"}
            >
              <ProgressTrack>
                <ProgressIndicator />
              </ProgressTrack>
            </Progress>
            {bar.goal && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 h-[10px] w-0.5 rounded-full bg-foreground"
                style={{ insetInlineStart: `${Math.min(100, Math.max(0, bar.goal.value))}%` }}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
