import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder cards, which have no identity of their own. */
const GROUPS = ["a", "b", "c"];
const ROWS = ["a", "b", "c"];
const STRIP = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

/** G3-loading: the back link, the title and the grid of milestones, only after 300 ms. */
export default function MilestonesLoading() {
  return (
    <Delayed>
      <main
        aria-busy="true"
        className="mx-auto flex max-w-[1180px] flex-col gap-6 px-(--page-gutter) py-10 max-md:py-6"
      >
        <div className="flex flex-col gap-3">
          <Skeleton shape="line" className="w-24" />
          <Skeleton shape="line" className="h-8 w-48" />
        </div>
        <Card className="gap-3">
          <div className="flex items-baseline justify-between gap-6">
            <Skeleton shape="line" className="h-8 w-48" />
            <Skeleton shape="line" className="w-32" />
          </div>
          <div className="grid auto-cols-fr grid-flow-col gap-1.5">
            {STRIP.map((cell) => (
              <Skeleton key={cell} shape="box" className="h-2" />
            ))}
          </div>
        </Card>
        <div className="grid gap-6 lg:grid-cols-3">
          {GROUPS.map((group) => (
            <Card key={group} className="h-fit gap-3">
              <Skeleton shape="line" className="h-5 w-32" />
              {ROWS.map((row) => (
                <div key={row} className="flex items-center gap-3 border-t border-halo pt-3.5">
                  <Skeleton shape="circle" className="size-10 shrink-0" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton shape="line" className="w-[60%]" />
                    <Skeleton shape="line" className="h-3 w-[80%]" />
                  </div>
                </div>
              ))}
            </Card>
          ))}
        </div>
        <Card className="gap-4">
          <Skeleton shape="line" className="h-5 w-40" />
          <div className="flex gap-10">
            {GROUPS.map((stat) => (
              <div key={stat} className="flex flex-col gap-2">
                <Skeleton shape="line" className="h-7 w-16" />
                <Skeleton shape="line" className="h-3 w-24" />
              </div>
            ))}
          </div>
          <Skeleton shape="block" className="h-16" />
        </Card>
      </main>
    </Delayed>
  );
}
