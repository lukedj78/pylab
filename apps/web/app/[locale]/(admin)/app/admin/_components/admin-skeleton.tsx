import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The admin tables' loading state (board I1-loading, shared by I2–I4): the title, the search field and the table as
 * stone, with the page's columns. It shows only after 300 ms, so a quick load never flashes it.
 */
export function AdminTableSkeleton({
  columns,
  rows = 8,
  search = true,
}: {
  columns: number;
  rows?: number;
  search?: boolean;
}) {
  return (
    <div
      aria-busy="true"
      className="animate-[kit-rise_calc(200ms*var(--motion-speed))_var(--ease-out)_300ms_backwards]"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <Skeleton shape="line" className="h-7 w-40" />
        {search && <Skeleton shape="field" className="w-56" />}
      </div>
      <Card className="gap-0 p-0">
        <div className="flex gap-6 border-b border-border-muted px-4 py-3">
          {Array.from({ length: Math.min(columns, 3) }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            <Skeleton key={i} shape="line" className="h-2.5 w-24" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <div key={row} className="flex items-center gap-6 border-b border-border-muted px-4 py-4 last:border-b-0">
            {Array.from({ length: columns }, (_, col) => (
              <Skeleton
                // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
                key={col}
                shape="line"
                className={col === 0 ? "h-3 w-1/4" : col % 2 ? "h-4 w-20" : "h-3 w-1/6"}
              />
            ))}
          </div>
        ))}
      </Card>
    </div>
  );
}

export function AdminTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">{children}</h1>
      {aside}
    </div>
  );
}

/**
 * The Measures page's loading state (board I5-loading): the title, the four figures and the funnel table as stone. It
 * shows only after 300 ms, so a quick load never flashes it.
 */
export function AdminMetricsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="animate-[kit-rise_calc(200ms*var(--motion-speed))_var(--ease-out)_300ms_backwards]"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <Skeleton shape="line" className="h-7 w-40" />
      </div>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Card key={i} className="gap-3">
            <Skeleton shape="line" className="h-2.5 w-2/5" />
            <Skeleton shape="line" className="h-7 w-2/5" />
            <Skeleton shape="line" className="h-3 w-4/5" />
            <Skeleton shape="pill" className="h-5 w-1/2" />
          </Card>
        ))}
      </div>
      <Card className="gap-0 p-0">
        <div className="flex gap-6 border-b border-border-muted px-4 py-3">
          {Array.from({ length: 4 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            <Skeleton key={i} shape="line" className="h-2.5 w-20" />
          ))}
        </div>
        {Array.from({ length: 4 }, (_, row) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <div key={row} className="flex items-center gap-6 border-b border-border-muted px-4 py-4 last:border-b-0">
            {Array.from({ length: 7 }, (_, col) => (
              <Skeleton
                // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
                key={col}
                shape="line"
                className={col === 0 ? "h-3 w-1/6" : "h-3 w-1/12"}
              />
            ))}
          </div>
        ))}
      </Card>
    </div>
  );
}
