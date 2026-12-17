import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * The PyLab mark: a prompt (`>_`) on a tile, and the name. Links home unless told otherwise. `tile="ink"` (the
 * default) is the night-ink tile with the prompt in cyan, for a light page; `tile="brand"` the cyan tile with the
 * prompt in night ink, for a night band (the public home).
 */
export function Wordmark({
  href = "/",
  tile = "ink",
  className,
}: {
  href?: string;
  tile?: "ink" | "brand";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 rounded-sm text-foreground no-underline", className)}
      aria-label="PyLab"
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-6 place-items-center rounded-sm font-mono text-[11px] leading-none font-medium",
          tile === "brand" ? "bg-brand text-brand-foreground" : "bg-brand-foreground text-brand",
        )}
      >
        {">_"}
      </span>
      <span className="text-subheading leading-none font-medium tracking-[-0.01em]">PyLab</span>
    </Link>
  );
}
