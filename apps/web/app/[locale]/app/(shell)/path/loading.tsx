import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder rows, which have no identity of their own. */
const MODULES = ["a", "b", "c", "d", "e"];

/**
 * D1-loading: the Path page's own layout, block for block: the eyebrow, the title, the lead, then one card per module
 * (ring, title, line, status), in the column the map leaves for them on the 1200px page (#14). Only after 300 ms.
 */
export default function PathLoading() {
  return (
    <Delayed>
      <main
        aria-busy="true"
        className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-(--page-gutter) py-12 max-md:py-6 [&>*]:max-w-[752px]"
      >
        <Skeleton shape="line" className="h-2.5 w-30" />
        <Skeleton shape="line" className="h-8 w-50" />
        <Skeleton shape="line" className="mb-2 w-[70%]" />
        {MODULES.map((key) => (
          <Card key={key} size="sm">
            <div className="flex items-center gap-4">
              <Skeleton shape="circle" className="size-[22px]" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton shape="line" className="h-4 w-[40%]" />
                <Skeleton shape="line" className="h-2.5 w-[25%]" />
              </div>
              <Skeleton shape="box" className="h-5 w-15" />
            </div>
          </Card>
        ))}
      </main>
    </Delayed>
  );
}
