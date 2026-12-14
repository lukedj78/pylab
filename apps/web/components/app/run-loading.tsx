import { Delayed } from "@/components/app/delayed";
import { Skeleton } from "@/components/ui/skeleton";

/** The placement test's and the exam's loading state: the top bar, then the instruction and the answer area. */
export function RunLoading() {
  return (
    <Delayed>
      <div aria-busy="true" className="min-h-dvh bg-background">
        <div className="flex h-14 items-center gap-6 border-b border-halo px-6 max-md:px-4">
          <Skeleton shape="line" className="w-24" />
          <Skeleton shape="line" className="h-1 flex-1" />
        </div>
        <div className="mx-auto grid w-full max-w-[1100px] gap-8 px-(--page-gutter) py-10 max-md:gap-5 max-md:py-6 md:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <Skeleton shape="line" className="w-28" />
            <Skeleton shape="line" className="h-6 w-[80%]" />
            <Skeleton shape="line" />
            <Skeleton shape="line" className="w-[70%]" />
          </div>
          <Skeleton className="h-56" />
        </div>
      </div>
    </Delayed>
  );
}
