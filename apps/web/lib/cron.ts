import { timingSafeEqual } from "node:crypto";

/** Whether the request carries `Authorization: Bearer $CRON_SECRET`, compared in constant time. No secret: never. */
export function cronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  const given = header ?? "";
  const expected = `Bearer ${secret}`;
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
