import { isRole, type Role } from "@pylab/auth/access";
import { pathBands } from "@pylab/contracts";
import type { AdminUserPlace } from "@pylab/services";
import type { BadgeVariant } from "@/components/ui/badge";

/** The role's badge colour, on the list and on the user page. */
export const ROLE_BADGE: Record<string, BadgeVariant> = {
  admin: "violet",
  author: "info",
  editor: "info",
  user: "secondary",
};

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** "P2 · Lists" on the list (J4); "Lists · lesson 3 of 7" on the user page (J5). */
export function placeLabel(t: Translate, place: AdminUserPlace, locale: string, long = false): string {
  if (!place) return t("place.none");
  if (place.kind === "exam") {
    const band = pathBands(place.path).from;
    return long ? t("detail.examReady", { path: band }) : t("place.exam", { path: band });
  }
  const module = locale === "it" ? place.module.it : place.module.en;
  if (!long) return t("place.lesson", { band: place.band, module });
  // The module's last step is its project; the lessons are counted without it, as on Today.
  return place.position === place.of
    ? t("detail.projectOf", { module })
    : t("detail.lessonOf", { module, position: place.position, of: place.of - 1 });
}

/** Today, yesterday, 3 days ago, 2 weeks ago… by the calendar of the server (close enough for "last seen"). */
export function lastSeen(date: Date | null, locale: string, never: string, now: Date = new Date()): string {
  if (!date) return never;
  const day = 24 * 60 * 60 * 1000;
  const start = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((start(now) - start(date)) / day);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (days < 7) return rtf.format(-days, "day");
  if (days < 60) return rtf.format(-Math.floor(days / 7), "week");
  return rtf.format(-Math.floor(days / 30), "month");
}

/** Highest first: a role stored as several ("author,admin") is shown, and edited, as the strongest of them. */
const RANK: Role[] = ["admin", "author", "editor", "user"];

/** The role a page shows for a stored role: the strongest known one, or user. */
export function primaryRole(stored: string | null): Role {
  const names = (stored ?? "").split(",").map((r) => r.trim());
  return RANK.find((r) => names.includes(r)) ?? (isRole(names[0]) ? names[0] : "user");
}
