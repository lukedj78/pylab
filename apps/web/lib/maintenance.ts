/** The time the window ends, in Italian time (MAINTENANCE_UNTIL, an ISO instant); nothing when it is not set. */
export function maintenanceEnd(env: Record<string, string | undefined> = process.env, locale = "en"): string | null {
  const until = env.MAINTENANCE_UNTIL?.trim();
  if (!until) return null;
  const at = new Date(until);
  if (Number.isNaN(at.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(at);
}

/** Whether the whole site is in its maintenance window (MAINTENANCE_MODE=1): the proxy then serves X3 for every page. */
export const inMaintenance = (env: Record<string, string | undefined> = process.env) => env.MAINTENANCE_MODE === "1";
