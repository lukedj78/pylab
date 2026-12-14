import { getProfile } from "@pylab/services";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app/app-header";
import { displayName } from "@/lib/display-name";
import { requireCaller } from "@/lib/session";

/** The learner's pages with the app header (Today; the Path and Review pages join it with their issues). */
export default async function ShellLayout({ children }: { children: ReactNode }) {
  const caller = await requireCaller("/app");
  const profile = await getProfile({ userId: caller.userId }).catch(() => null);
  return (
    <div className="min-h-dvh bg-page">
      <AppHeader
        current="today"
        band={profile ? (profile.overallBand ?? "P1") : null}
        earned={profile?.earnedBand ?? null}
        name={displayName(caller)}
      />
      {children}
    </div>
  );
}
