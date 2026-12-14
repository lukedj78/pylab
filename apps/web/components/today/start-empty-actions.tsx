"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { startFromP1Action } from "@/app/[locale]/app/(shell)/actions";
import { Button, buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** First access (C1, empty): the placement test is the primary action; "Start from P1" is beside it. */
export function StartEmptyActions() {
  const t = useTranslations("Today");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Link href="/app/placement" className={buttonClass({ variant: "brand" })} data-testid="take-placement">
        {t("takeTest")}
      </Link>
      <Button variant="secondary" pending={pending} onClick={() => start(() => startFromP1Action())}>
        {t("startP1")}
      </Button>
    </div>
  );
}
