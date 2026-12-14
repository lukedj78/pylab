/**
 * A short name for the device a passkey is made on, from the browser's user agent: "iPhone", "Mac", "Android"... It
 * names the passkey in the account page's list (board F1: "Passkey · iPhone"). Null when it cannot tell.
 */
export function deviceName(userAgent: string): string | null {
  if (/iPhone/i.test(userAgent)) return "iPhone";
  if (/iPad/i.test(userAgent)) return "iPad";
  if (/Android/i.test(userAgent)) return "Android";
  if (/CrOS/i.test(userAgent)) return "Chromebook";
  if (/Macintosh|Mac OS X/i.test(userAgent)) return "Mac";
  if (/Windows/i.test(userAgent)) return "Windows";
  if (/Linux/i.test(userAgent)) return "Linux";
  return null;
}

/** The cookie that keeps "Later" on the passkey offer (board A5): no offer again on this device for a week. */
export const PASSKEY_LATER_COOKIE = "pylab-passkey-later";
export const PASSKEY_LATER_SECONDS = 7 * 24 * 60 * 60;
