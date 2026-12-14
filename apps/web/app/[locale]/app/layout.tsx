import type { ReactNode } from "react";
import { requireCaller } from "@/lib/session";

/**
 * The signed-in area. The proxy has only seen a session cookie; this verifies the session on every request (an
 * expired or forged one goes to sign-in) before any page below reads the learner's data.
 */
export default async function SignedInLayout({ children }: { children: ReactNode }) {
  await requireCaller("/app");
  return children;
}
