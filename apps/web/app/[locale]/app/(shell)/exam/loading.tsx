import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder parts, which have no identity of their own. */
const PARTS = ["a", "b", "c"];

/** E1-loading: the exam intro's title, lead, the list of parts and the start button, only after 300 ms. */
export default function ExamLoading() {
  return (
    <Delayed>
      <main
        aria-busy="true"
        className="mx-auto flex w-full max-w-[720px] flex-col gap-5 px-(--page-gutter) py-12 max-md:py-8"
      >
        <Skeleton shape="line" className="h-8 w-[70%]" />
        <Skeleton shape="line" className="w-[90%]" />
        <Card size="sm" className="gap-4">
          {PARTS.map((part) => (
            <div key={part} className="flex items-center gap-3">
              <Skeleton shape="circle" className="size-7" />
              <Skeleton shape="line" className="w-[60%]" />
            </div>
          ))}
        </Card>
        <Card size="sm" className="gap-2">
          <Skeleton shape="line" className="h-3 w-24" />
          {PARTS.map((rule) => (
            <Skeleton key={rule} shape="line" className="w-[85%]" />
          ))}
        </Card>
        <Skeleton shape="pill" className="w-40" />
      </main>
    </Delayed>
  );
}
