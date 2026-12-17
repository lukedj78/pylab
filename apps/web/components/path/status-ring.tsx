import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

type Status = "done" | "current" | "upcoming";

/** The status ring of a module or a step (DESIGN.md, Objective Row): empty, in progress in Run Cyan, done in Pass Green. */
export function StatusRing({
  status,
  square = false,
  size = "md",
}: {
  status: Status;
  square?: boolean;
  size?: "sm" | "md";
}) {
  const box = size === "md" ? "size-[22px]" : "size-5";
  if (status === "done") {
    return (
      <span
        aria-hidden
        className={cn(
          "grid shrink-0 place-items-center rounded-full bg-success text-success-foreground [--icon-size:12px]",
          box,
        )}
      >
        <Icon name="check" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "shrink-0 border",
        box,
        square ? "rounded-(--radius-check)" : "rounded-full",
        status === "current" ? "border-2 border-brand bg-selected" : "border-halo",
      )}
    />
  );
}
