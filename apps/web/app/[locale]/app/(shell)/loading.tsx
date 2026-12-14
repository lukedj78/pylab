import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder rows, which have no identity of their own. */
const STEPS = ["a", "b", "c", "d", "e"];
const LESSONS = ["a", "b", "c", "d", "e", "f"];
const DAYS = ["a", "b", "c", "d", "e", "f", "g"];

/**
 * C1-loading: Today's own layout, block for block: the greeting, the level trail, the continue card (eyebrow, title,
 * line, button), the week and the milestones, and the module map. Only after 300 ms.
 */
export default function TodayLoading() {
  return (
    <Delayed>
      <main
        aria-busy="true"
        className="mx-auto flex max-w-[1180px] flex-col gap-6 px-(--page-gutter) py-10 max-md:py-6"
      >
        <Skeleton shape="line" className="h-9 w-64" />
        <Card size="sm" className="gap-3">
          <div className="flex items-center justify-between gap-4">
            <Skeleton shape="line" className="w-32" />
            <Skeleton shape="line" className="w-24" />
          </div>
          <div className="flex items-center gap-3">
            {STEPS.map((step) => (
              <Skeleton key={step} shape="pill" className="h-2 flex-1" />
            ))}
          </div>
        </Card>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card className="gap-4 p-8">
              <Skeleton shape="line" className="h-3 w-40" />
              <Skeleton shape="line" className="h-8 w-[80%]" />
              <Skeleton shape="line" className="w-[60%]" />
              <Skeleton shape="pill" className="w-48" />
            </Card>
            <div className="grid gap-6 md:grid-cols-2">
              <Card size="sm" className="gap-3">
                <Skeleton shape="line" className="w-24" />
                <div className="flex items-end justify-between gap-2">
                  {DAYS.map((day) => (
                    <Skeleton key={day} shape="box" className="h-10 w-6" />
                  ))}
                </div>
              </Card>
              <Card size="sm" className="gap-3">
                <Skeleton shape="line" className="w-28" />
                <div className="flex gap-3">
                  <Skeleton shape="circle" className="size-12" />
                  <Skeleton shape="circle" className="size-12" />
                  <Skeleton shape="circle" className="size-12" />
                </div>
              </Card>
            </div>
          </div>
          <Card size="sm" className="gap-3">
            <Skeleton shape="line" className="h-5 w-40" />
            {LESSONS.map((lesson) => (
              <div key={lesson} className="flex items-center gap-3">
                <Skeleton shape="circle" className="size-5" />
                <Skeleton shape="line" />
              </div>
            ))}
          </Card>
        </div>
      </main>
    </Delayed>
  );
}
