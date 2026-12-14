import { getTranslations } from "next-intl/server";
import { Delayed } from "@/components/app/delayed";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const BANDS = ["P1", "P2", "P3", "P4", "P5"];
const SKILLS = ["a", "b", "c", "d"];

/** B4-loading: while the result is worked out, the page's shape, only once it takes longer than 300 ms. */
export default async function PlacementResultLoading() {
  const t = await getTranslations("PlacementResult");
  return (
    <Delayed>
      <main aria-busy="true" className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-(--page-gutter) py-12">
        <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">
          {t("loadingEyebrow")}
        </p>
        <h1 className="m-0 font-heading text-heading-lg">{t("loadingTitle")}</h1>
        <p className="m-0 text-body text-muted-foreground">{t("loadingText")}</p>
        <div className="grid grid-cols-5 gap-2">
          {BANDS.map((band) => (
            <Skeleton key={band} className="h-10" />
          ))}
        </div>
        <Card size="sm" className="gap-4">
          {SKILLS.map((skill) => (
            <div key={skill} className="flex flex-col gap-2">
              <Skeleton shape="line" className="w-1/2" />
              <Skeleton shape="line" className="h-1.5" />
            </div>
          ))}
        </Card>
      </main>
    </Delayed>
  );
}
