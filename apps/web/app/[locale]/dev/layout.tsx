import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireDevTools } from "@/lib/dev-only";

// Rendered per request, so the guard reads the server's NODE_ENV and not the build's.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dev", robots: { index: false, follow: false } };

/** Every page under /[locale]/dev: local `next dev` only, a 404 on every build (lib/dev-only.ts). */
export default function DevLayout({ children }: { children: ReactNode }) {
  requireDevTools();
  return children;
}
