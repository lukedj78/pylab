import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder parts, which have no identity of their own. */
const PARTS = ["a", "b", "c"];

/** E3/E4-loading: the badge, the title and the parts' outcome, only after 300 ms. */
export default function ExamResultLoading() {
  return (
    <Delayed>
      <main
        aria-busy="true"
        className="mx-auto flex w-full max-w-[600px] flex-col items-center gap-5 px-(--page-gutter) py-12 max-md:py-8"
      >
        <Skeleton shape="line" className="h-3 w-32" />
        <Skeleton shape="circle" className="size-24" />
        <Skeleton shape="line" className="h-8 w-[70%]" />
        <Skeleton shape="line" className="w-[80%]" />
        <Card size="sm" className="w-full gap-4">
          {PARTS.map((part) => (
            <div key={part} className="flex items-center justify-between gap-3">
              <Skeleton shape="line" className="w-[40%]" />
              <Skeleton shape="line" className="w-12" />
            </div>
          ))}
        </Card>
      </main>
    </Delayed>
  );
}
