"use client";
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@/components/ui/progress";

export type SpendBar = { key: string; label: string; ariaLabel: string; valueText: string; usd: number };

/**
 * The bars of the last days: one vertical progress each, the day's spend over the week's peak (the peak stops short of
 * full, which the kit would colour as done). A client component, because the kit's Progress looks for its own track
 * among the children it is given.
 */
export function SpendChart({ bars }: { bars: SpendBar[] }) {
  const peak = Math.max(...bars.map((b) => b.usd), 0);
  return (
    <ul className="m-0 mt-4 flex list-none items-end justify-between gap-1 p-0 sm:gap-2">
      {bars.map((bar) => (
        <li key={bar.key} className="flex flex-1 justify-center">
          <Progress
            orientation="vertical"
            value={peak > 0 ? Math.round((bar.usd / peak) * 90) : 0}
            aria-label={bar.ariaLabel}
            aria-valuetext={bar.valueText}
            className="[--progress-length:120px] [--progress-thickness:24px] sm:[--progress-thickness:48px]"
          >
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
            <ProgressLabel variant="caption">{bar.label}</ProgressLabel>
          </Progress>
        </li>
      ))}
    </ul>
  );
}
