import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/** The PyLab mark: a prompt (`>_`) on a night-ink tile, and the name. Links home unless told otherwise. */
export function Wordmark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 rounded-sm text-foreground no-underline", className)}
      aria-label="PyLab"
    >
      <span
        aria-hidden="true"
        className="grid size-6 place-items-center rounded-sm bg-brand-foreground font-mono text-[11px] leading-none font-medium text-brand"
      >
        {">_"}
      </span>
      <span className="text-subheading leading-none font-medium tracking-[-0.01em]">PyLab</span>
    </Link>
  );
}
