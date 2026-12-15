import { pathBands } from "@pylab/contracts";
import { getProfile } from "@pylab/services";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { PasskeyPrompt } from "@/components/account/passkey-prompt";
import { AppHeader } from "@/components/app/app-header";
import { AppTabBar } from "@/components/app/app-tab-bar";
import { currentAccess } from "@/lib/access";
import { displayName } from "@/lib/display-name";
import { PASSKEY_LATER_COOKIE } from "@/lib/passkey-device";
import { myPasskeys } from "@/lib/passkeys";
import { requireCaller } from "@/lib/session";

/**
 * Whether to offer a passkey (board A5): the person has none, did not answer "Later" on this device this week, and is
 * the person themselves (an admin seeing the app as them for support cannot add one). The dialog opens on Today only.
 */
async function offerPasskey(userId: string): Promise<boolean> {
  const [jar, access] = await Promise.all([cookies(), currentAccess()]);
  if (jar.has(PASSKEY_LATER_COOKIE) || !access || access.impersonatedBy) return false;
  const passkeys = await myPasskeys(userId).catch(() => null);
  return passkeys !== null && passkeys.length === 0;
}

/**
 * The learner's pages with the app header (Today, Path, Review, Account), and the
 * passkey offer (A5) after a sign-in by code.
 */
export default async function ShellLayout({ children }: { children: ReactNode }) {
  const caller = await requireCaller("/app");
  const [profile, offer] = await Promise.all([
    getProfile({ userId: caller.userId }).catch(() => null),
    offerPasskey(caller.userId),
  ]);
  return (
    <div className="min-h-dvh bg-page max-md:pb-[calc(3.5rem+1px+env(safe-area-inset-bottom))]">
      <AppHeader
        band={
          profile ? (profile.overallBand ?? (profile.currentPath ? pathBands(profile.currentPath).from : null)) : null
        }
        estimated={profile?.overallBand != null}
        earned={profile?.earnedBand ?? null}
        name={displayName(caller)}
      />
      {children}
      <AppTabBar />
      {offer && <PasskeyPrompt />}
    </div>
  );
}
