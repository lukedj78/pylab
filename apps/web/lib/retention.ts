/**
 * DATA_RETENTION_DAYS: the learner's code older than this many days is cleared by the daily job
 * (retentionRepository.purge: the code of code_submissions is cleared; the outcome of each run
 * stays). Unset or empty: the default, 180 days (decided in the Sprint 2 lesson PR: long enough to
 * look back at a whole level's work, short enough not to keep code nobody reads). "off": nothing is
 * removed. Below 30 or not a whole number: refused (off, with a warning), so a typo such as "0" or
 * "9O" can never wipe recent work.
 */
export const RETENTION_MIN_DAYS = 30;
export const RETENTION_DEFAULT_DAYS = 180;

export function retentionDays(env: Record<string, string | undefined> = process.env): number | null {
  const raw = env.DATA_RETENTION_DAYS?.trim();
  if (!raw) return RETENTION_DEFAULT_DAYS;
  if (raw.toLowerCase() === "off") return null;
  const days = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(days) || days < RETENTION_MIN_DAYS) {
    console.warn(
      `[retention] DATA_RETENTION_DAYS="${raw}" ignored: a whole number of days, at least ${RETENTION_MIN_DAYS}, or off`,
    );
    return null;
  }
  return days;
}
