import "server-only";
import { getCaller } from "@pylab/auth";
import type { Caller } from "@pylab/contracts";
import type { Learner } from "@pylab/services";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { getAuth } from "./auth";

/** The signed-in person of this request, from the verified Better Auth session; null when there is none. */
export const currentCaller = cache(async (): Promise<Caller | null> => {
  try {
    return await getCaller(getAuth(), await headers());
  } catch {
    return null;
  }
});

/**
 * The learner of a signed-in page or action. The proxy only checks that a cookie exists; this verifies the session
 * and sends anyone without a valid one to sign-in, back to `next` afterwards.
 */
export async function requireCaller(next?: string): Promise<Caller> {
  const caller = await currentCaller();
  if (caller) return caller;
  const locale = await getLocale();
  const query = next ? `?next=${encodeURIComponent(`/${locale}${next}`)}` : "";
  return redirect({ href: `/sign-in${query}`, locale });
}

export async function requireLearner(next?: string): Promise<Learner> {
  const caller = await requireCaller(next);
  return { userId: caller.userId };
}
