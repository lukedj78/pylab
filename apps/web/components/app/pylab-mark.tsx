import { cn } from "@/lib/cn";

/** The mark: a terminal prompt in a rounded square, then the name. */
export function PylabMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-heading text-foreground", className)}>
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-(--radius-sm) bg-foreground font-mono text-[11px] text-(--brand)"
      >
        {">_"}
      </span>
      <span className="font-mono text-lg tracking-tight">PyLab</span>
    </span>
  );
}
