"use client";

import { useSyncExternalStore } from "react";
import { APPLY_THEME_SCRIPT } from "../../lib/theme";

const noChange = () => () => {};

/**
 * The theme's head script (lib/theme.ts): in the server's HTML, so it runs before the first paint and the page never
 * flashes the wrong scheme. React never runs a script it creates on the client, and says so in the console ("Encountered
 * a script tag while rendering React component"): that happens when the root layout renders again in the browser, as
 * a change of language does. So the script exists only in the server's HTML and while hydrating it; a render in the
 * browser draws nothing (the class it set on <html> stays, and the account page's switch applies a new choice itself).
 */
export function ThemeScript() {
  const fromServer = useSyncExternalStore(
    noChange,
    () => false,
    () => true,
  );
  if (!fromServer) return null;
  // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script (lib/theme.ts), no input in it.
  return <script dangerouslySetInnerHTML={{ __html: APPLY_THEME_SCRIPT }} />;
}
