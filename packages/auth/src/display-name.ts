/**
 * The name a person gives at sign-up is printed in the greeting of every auth email PyLab sends. An unchecked name
 * lets anyone put their own text or link in an email signed by PyLab ("Luca, your account is locked: evil.example").
 * So a name holds letters, spaces, apostrophes, hyphens and dots only, and nothing that reads as a domain.
 */
export const DISPLAY_NAME_MAX_LENGTH = 60;

const ALLOWED = /^[\p{L}\p{M}' .\-’]+$/u;
// A dot must end a word ("J. R. Smith", "Jr."): a dot followed by anything but a space or the end reads as a domain
// ("evil.example", "x.co"). Checked after NFKC (fullwidth dots become ".") and with combining marks removed, so
// "evil.c\u0301om" cannot slip a mark between the dot and the letters.
const DOT_INSIDE_WORD = /\.(?!\s|$)/u;

export function isSafeDisplayName(name: string): boolean {
  const trimmed = name.trim();
  const normalized = trimmed.normalize("NFKC");
  return (
    trimmed.length > 0 &&
    trimmed.length <= DISPLAY_NAME_MAX_LENGTH &&
    ALLOWED.test(trimmed) &&
    ALLOWED.test(normalized) &&
    !DOT_INSIDE_WORD.test(normalized.replace(/\p{M}/gu, ""))
  );
}
