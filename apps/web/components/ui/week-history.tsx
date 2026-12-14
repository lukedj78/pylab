import { cn } from "@/lib/cn";

type WeekState = "met" | "partial" | "none" | "current";

const swatch: Record<WeekState, string> = {
  met: "bg-success",
  partial: "bg-success/30",
  none: "bg-track",
  current: "border-2 border-brand bg-background",
};

/**
 * PyLab primitive (DESIGN.md "kit gap: WeekHistory"): to be promoted into the ui-agent kit, as the Code Editor was (#10).
 *
 * The last weeks as squares (16px, or 20px with `size="md"`; 4px radius): goal met in Pass Green, partial in a light
 * green tint, none in Porcelain, this week outlined. Each square carries its words for a screen reader; `legend`
 * draws the key below. It holds no words of its own: the caller passes them.
 */
export function WeekHistory({
  weeks,
  size = "sm",
  legend,
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  className,
}: {
  weeks: readonly { key: string; state: WeekState; label: string }[];
  size?: "sm" | "md";
  legend?: readonly { state: WeekState; label: string }[];
  "aria-label"?: string;
  "aria-labelledby"?: string;
  className?: string;
}) {
  return (
    <>
      <ol
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", size === "md" && "max-md:gap-1", className)}
      >
        {weeks.map((week) => (
          <li key={week.key} className="inline-flex">
            <span
              className={cn(
                "rounded-(--radius-check)",
                size === "md" ? "size-5 max-md:size-4" : "size-4",
                swatch[week.state],
              )}
            >
              <span className="sr-only">{week.label}</span>
            </span>
          </li>
        ))}
      </ol>
      {legend ? (
        <ul aria-hidden className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm text-muted-foreground">
          {legend.map((item) => (
            <li key={item.state} className="flex items-center gap-2">
              <span className={cn("size-3 rounded-(--radius-check)", swatch[item.state])} />
              {item.label}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
