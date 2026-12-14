import { Delayed } from "@/components/app/delayed";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder lines, which have no identity of their own. */
const LINES = ["a", "b", "c", "d", "e", "f"];

/** C2-loading: the three columns' shape, once loading takes longer than 300 ms. */
export default function LessonLoading() {
  return (
    <Delayed>
      <div aria-busy="true" className="min-h-dvh bg-background">
        <div className="h-14 border-b border-halo" />
        <div className="grid gap-6 p-6 lg:grid-cols-[260px_400px_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 rounded-(--radius-surface) border border-halo p-4 max-lg:hidden">
            {LINES.slice(0, 5).map((line) => (
              <Skeleton key={line} shape="line" />
            ))}
          </div>
          <div className="flex flex-col gap-3">
            <Skeleton shape="line" className="w-28" />
            <Skeleton shape="line" className="h-6 w-[80%]" />
            <Skeleton shape="line" />
            <Skeleton shape="line" className="w-[70%]" />
            <Skeleton className="h-16" />
          </div>
          <Skeleton className="h-56" />
        </div>
      </div>
    </Delayed>
  );
}
