/**
 * The colour scheme the person chose on the account page (board F1): light, dark, or the system's ("system", the
 * default). Kept in a cookie on this device, so the document's first paint already has it (app/[locale]/layout.tsx).
 */
export const THEME_COOKIE = "pylab-theme";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

/** The stored choice, or "system" for anything else (no cookie, an old or forged value). */
export function themeOf(value: string | undefined | null): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

/** A year: the choice stays until the person changes it. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Runs in the document's head before the first paint: `.dark` from the stored choice, or from the system while the
 * choice is "system" (and again whenever the system changes). A fixed script, no input in it.
 */
export const APPLY_THEME_SCRIPT = `(() => {
  const query = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const chosen = (document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/) || [])[1];
    document.documentElement.classList.toggle("dark", chosen ? chosen === "dark" : query.matches);
  };
  apply();
  query.addEventListener("change", apply);
})();`;

/** Applies a choice now, in the browser, and keeps it for the next visits. */
export function applyTheme(theme: Theme) {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  // biome-ignore lint/suspicious/noDocumentCookie: one fixed cookie; the Cookie Store API is missing in some browsers.
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax${secure}`;
  const dark = theme === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : theme === "dark";
  document.documentElement.classList.toggle("dark", dark);
}
