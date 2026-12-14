import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder rows, which have no identity of their own. */
const ROWS = ["a", "b", "c", "d"];

/** F1-loading: the title and the sections (profile rows, passkeys, beta), only after 300 ms. */
export default function AccountLoading() {
  return (
    <Delayed>
      <main aria-busy="true" className="mx-auto flex max-w-[672px] flex-col gap-4 px-(--page-gutter) py-10 max-md:py-6">
        <Skeleton shape="line" className="h-8 w-40" />
        <Card className="gap-4">
          <Skeleton shape="line" className="h-5 w-24" />
          {ROWS.map((row) => (
            <div key={row} className="flex items-center justify-between gap-4">
              <Skeleton shape="line" className="w-24" />
              <Skeleton shape="line" className="w-40" />
            </div>
          ))}
        </Card>
        <Card className="gap-3">
          <Skeleton shape="line" className="h-5 w-28" />
          <Skeleton shape="line" className="w-[60%]" />
        </Card>
      </main>
    </Delayed>
  );
}
