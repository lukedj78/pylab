import type { ReactNode } from "react";

/**
 * The document lives in [locale]/layout.tsx, which knows the language. This root layout only passes it through, so
 * that app/not-found.tsx has a layout to render in when a path carries no locale at all (next-intl's documented setup).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
