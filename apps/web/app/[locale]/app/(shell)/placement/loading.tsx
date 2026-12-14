import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Keys for placeholder cards, which have no identity of their own. */
const SKILLS = ["a", "b", "c", "d"];

/** B1-loading: the intro's eyebrow, title, lead, four skill cards and the start button, only after 300 ms. */
export default function PlacementLoading() {
  return (
    <Delayed>
      <main
        aria-busy="true"
        className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-(--page-gutter) py-12 max-md:py-8"
      >
        <Skeleton shape="line" className="h-3 w-32" />
        <Skeleton shape="line" className="h-8 w-[70%]" />
        <Skeleton shape="line" className="w-[90%]" />
        <div className="grid grid-cols-4 gap-3 max-md:grid-cols-2">
          {SKILLS.map((skill) => (
            <Card key={skill} size="sm" className="gap-2">
              <Skeleton shape="line" className="w-6" />
              <Skeleton shape="line" className="w-[70%]" />
              <Skeleton shape="line" />
            </Card>
          ))}
        </div>
        <Skeleton shape="pill" className="w-40" />
      </main>
    </Delayed>
  );
}
