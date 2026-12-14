import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { AccountMenu } from "./account-menu";
import { PylabMark } from "./pylab-mark";

/**
 * The learner's header (boards C1, D1): the mark, the sections that exist so far (Today; the Path and Review pages
 * arrive with their issues), the level as an estimate and the account menu.
 */
export async function AppHeader({
  current,
  band,
  earned = null,
  name,
}: {
  current: "today";
  band: string | null;
  /** The band earned by exam: shown as earned (Pass Wash) while no higher estimate replaces it. */
  earned?: string | null;
  name: string;
}) {
  const t = await getTranslations("App");
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?";
  return (
    <header className="sticky top-0 z-20 border-b border-halo bg-background">
      <div className="mx-auto flex h-14 max-w-(--page-max-width) items-center gap-6 px-(--page-gutter)">
        <Link href="/app" className="no-underline" aria-label={t("home")}>
          <PylabMark />
        </Link>
        <nav aria-label={t("nav")} className="flex items-center gap-1">
          <Link
            href="/app"
            aria-current={current === "today" ? "page" : undefined}
            className="rounded-(--radius-sm) px-3 py-1.5 text-sm text-foreground no-underline hover:bg-selected aria-[current=page]:bg-selected aria-[current=page]:font-label"
          >
            {t("today")}
          </Link>
        </nav>
        <div className="ms-auto flex items-center gap-3">
          {earned && (!band || band <= earned) ? (
            <Badge variant="success" className="font-mono" data-testid="header-band">
              {t("bandEarned", { band: earned })}
            </Badge>
          ) : band ? (
            <Badge variant="info" className="font-mono" data-testid="header-band">
              {t("bandEstimate", { band })}
            </Badge>
          ) : null}
          <AccountMenu initials={initials} name={name} />
        </div>
      </div>
    </header>
  );
}
