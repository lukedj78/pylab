const PROBE_ORIGIN = "http://same-site.invalid";

/**
 * A post-sign-in destination taken from the query string: only same-site paths, never `//host` or a full URL.
 * Browsers drop tab and newline characters from URLs and read `\` as `/`, so `/<TAB>/evil.com` would become
 * `//evil.com`: any control character or backslash is refused, and the path must resolve on our own origin.
 */
export function safeNext(value: string | null | undefined, fallback: string): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are exactly what this refuses.
  if (/[\u0000-\u001F\u007F\\]/.test(value)) return fallback;
  try {
    if (new URL(value, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return fallback;
  } catch {
    return fallback;
  }
  return value;
}
