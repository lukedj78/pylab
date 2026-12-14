import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder lines, which have no identity of their own. */
const LINES = ["a", "b", "c", "d", "e", "f"];

/** C1-loading: the page's shape, only once loading takes longer than 300 ms. */
export default function TodayLoading() {
  return (
    <Delayed>
      <main aria-busy="true" className="mx-auto flex max-w-[1180px] flex-col gap-6 px-(--page-gutter) py-10">
        <Skeleton shape="line" className="h-7 w-48" />
        <Card size="sm" className="gap-3">
          <Skeleton shape="line" className="w-40" />
          <Skeleton shape="line" className="h-1.5" />
        </Card>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="gap-4 p-8">
            <Skeleton shape="line" className="w-56" />
            <Skeleton shape="line" className="h-8 w-[80%]" />
            <Skeleton shape="line" className="w-[60%]" />
            <Skeleton shape="pill" className="w-48" />
          </Card>
          <Card size="sm" className="gap-3">
            {LINES.slice(0, 6).map((line) => (
              <Skeleton key={line} shape="line" />
            ))}
          </Card>
        </div>
      </main>
    </Delayed>
  );
}
