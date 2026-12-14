import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** C6-loading: the review's shape (title, progress, one card with its code and options), only after 300 ms. */
export default function ReviewLoading() {
  return (
    <Delayed>
      <main aria-busy="true" className="mx-auto flex max-w-[640px] flex-col gap-4 px-(--page-gutter) py-10">
        <div className="flex items-center justify-between gap-4">
          <Skeleton shape="line" className="h-6 w-36" />
          <Skeleton shape="line" className="w-16" />
        </div>
        <Skeleton shape="line" className="h-1" />
        <Card className="gap-4">
          <Skeleton shape="line" className="w-24" />
          <Skeleton shape="line" className="h-5 w-[80%]" />
          <Skeleton shape="block" className="h-24" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton shape="block" className="h-11" />
            <Skeleton shape="block" className="h-11" />
          </div>
        </Card>
      </main>
    </Delayed>
  );
}
