"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { startFromP1Action } from "@/app/[locale]/app/(shell)/actions";
import { Button } from "@/components/ui/button";

/**
 * "Start from P1". The placement test (B1, Sprint 3) will be the primary action beside it; until it exists this is
 * the only one, so it takes the brand fill.
 */
export function StartEmptyActions() {
  const t = useTranslations("Today");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Button variant="brand" pending={pending} onClick={() => start(() => startFromP1Action())}>
        {t("startP1")}
      </Button>
    </div>
  );
}
