"use client";

import { bandSchema } from "@pylab/contracts";
import { MILESTONE_IDS } from "@pylab/progress-policy";
import { useState } from "react";
import { milestoneParts } from "@/components/milestones/milestone-text";
import { MilestoneToast } from "@/components/milestones/milestone-toast";

/** The milestones this lesson earned, handed over by the lesson in `?earned=`: only known ones become a toast. */
export function LessonDoneToasts({ earned }: { earned?: string }) {
  const [keys, setKeys] = useState(() =>
    (earned ?? "")
      .split(",")
      .filter((key) => {
        const { id, band } = milestoneParts(key);
        return (
          (MILESTONE_IDS as readonly string[]).includes(id) && (band === null || bandSchema.safeParse(band).success)
        );
      })
      .slice(0, 6),
  );
  return <MilestoneToast keys={keys} onDone={(shown) => setKeys((current) => current.slice(shown))} />;
}
