import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** C5-loading: the end of the lesson's own blocks (title, numbers, the thing to remember, the module), after 300 ms. */
export default function LessonDoneLoading() {
  return (
    <Delayed>
      <main aria-busy="true" className="mx-auto flex w-full max-w-[720px] flex-col gap-5 p-6 py-10 max-md:p-4">
        <div className="flex items-center gap-4">
          <Skeleton shape="circle" className="size-14" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton shape="line" className="w-32" />
            <Skeleton shape="line" className="h-7 w-[70%]" />
          </div>
        </div>
        <Skeleton shape="line" className="h-10 w-64" />
        <Card size="sm" className="gap-3">
          <Skeleton shape="line" className="w-28" />
          <Skeleton className="h-16" />
        </Card>
        <Card size="sm" className="gap-3">
          <Skeleton shape="line" className="w-40" />
          <Skeleton shape="pill" className="h-2" />
        </Card>
        <Skeleton shape="pill" className="h-11 w-full" />
      </main>
    </Delayed>
  );
}
