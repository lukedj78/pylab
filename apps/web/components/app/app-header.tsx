import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { AccountMenu } from "./account-menu";
import { AppNav } from "./app-nav";
import { PylabMark } from "./pylab-mark";

/**
 * The learner's header (boards C1, C6, D1): the mark, the sections (AppNav marks the current one), the level as an
 * estimate and the account menu.
 */
export async function AppHeader({
  band,
  earned = null,
  estimated = true,
  name,
  avatar = null,
  isAdmin = false,
}: {
  band: string | null;
  /** The band earned by exam: shown as earned (Pass Wash) while no higher estimate replaces it. */
  earned?: string | null;
  /** False when no placement test was taken: the band is the path's, not an estimate. */
  estimated?: boolean;
  name: string;
  /** The avatar the person chose (K1): null for the initials. */
  avatar?: string | null;
  isAdmin?: boolean;
}) {
  const t = await getTranslations("App");
  return (
    <header className="sticky top-0 z-20 border-b border-halo bg-background">
      <div className="mx-auto flex h-14 max-w-(--page-max-width) items-center gap-6 px-(--page-gutter)">
        <Link href="/app" className="no-underline" aria-label={t("home")}>
          <PylabMark />
        </Link>
        <AppNav />
        <div className="ms-auto flex items-center gap-3">
          {earned && (!band || band <= earned) ? (
            <Badge variant="success" className="font-mono" data-testid="header-band">
              {t("bandEarned", { band: earned })}
            </Badge>
          ) : band ? (
            <Badge variant="info" className="font-mono" data-testid="header-band">
              {estimated ? t("bandEstimate", { band }) : band}
            </Badge>
          ) : null}
          <AccountMenu avatar={avatar} name={name} isAdmin={isAdmin} />
        </div>
      </div>
    </header>
  );
}
