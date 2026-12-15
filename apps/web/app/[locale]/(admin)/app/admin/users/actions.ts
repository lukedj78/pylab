"use server";

import { assessFinalProject, modelRubricAssessor, reassessExam } from "@pylab/services";
import { after } from "next/server";
import { hasLocale } from "next-intl";
import { z } from "zod";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";

export type ReassessResult = { ok: true; outcome: "none" | "running" | "resumed" } | { ok: false };

/**
 * I1, "Resume the exam's assessment" (#166): for a learner whose final project's review is stuck, the run that failed
 * is asked again, and the assessment then runs after the response, as after a hand-in. Permission exam:reassess; the
 * services record the action. The work after the response shares the request's `maxDuration` (300 s, page.tsx): no
 * assessor call starts that could not end in time, and the learner's page asks for the rest.
 */
export async function reassessExamAction(input: { userId: string; locale: string }): Promise<ReassessResult> {
  const deadline = new Date(Date.now() + 280_000);
  const locale = hasLocale(routing.locales, input.locale) ? input.locale : routing.defaultLocale;
  const actor = await requirePermission(locale, { exam: ["reassess"] }, "/app/admin/users");
  const parsed = z.string().min(1).max(200).safeParse(input.userId);
  if (!parsed.success) return { ok: false };
  const target = { userId: parsed.data };
  try {
    const { outcome } = await reassessExam(actor, target, { locale });
    if (outcome === "resumed") {
      after(async () => {
        try {
          await assessFinalProject(target, {}, { locale, assessor: modelRubricAssessor, deadline });
        } catch (error) {
          console.error(`[exam] the resumed assessment failed (${error instanceof Error ? error.name : "error"})`);
        }
      });
    }
    return { ok: true, outcome };
  } catch {
    return { ok: false };
  }
}
