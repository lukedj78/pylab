import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** J1-loading: the to-do, four figures and four charts as stone. It shows only after 300 ms. */
export default function AdminOverviewLoading() {
  return (
    <div
      aria-busy="true"
      className="animate-[kit-rise_calc(200ms*var(--motion-speed))_var(--ease-out)_300ms_backwards]"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <Skeleton shape="line" className="h-7 w-40" />
        <Skeleton shape="pill" className="h-8 w-56" />
      </div>
      <Card className="mb-4 gap-3">
        <Skeleton shape="line" className="h-2.5 w-24" />
        <Skeleton shape="line" className="h-4 w-3/5" />
        <Skeleton shape="line" className="h-4 w-2/5" />
      </Card>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Card key={i} className="gap-3">
            <Skeleton shape="line" className="h-2.5 w-2/5" />
            <Skeleton shape="line" className="h-7 w-2/5" />
            <Skeleton shape="pill" className="h-5 w-1/2" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Card key={i} className="gap-3">
            <Skeleton shape="line" className="h-3 w-1/3" />
            <Skeleton shape="line" className="h-3 w-4/5" />
            <Skeleton shape="line" className="h-2 w-full" />
            <Skeleton shape="line" className="h-2 w-full" />
            <Skeleton shape="line" className="h-2 w-3/4" />
          </Card>
        ))}
      </div>
    </div>
  );
}
