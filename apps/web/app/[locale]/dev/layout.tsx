import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireDevTools } from "@/lib/dev-only";

// Rendered per request: the guard reads the session and the server's NODE_ENV, never the build's.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dev", robots: { index: false, follow: false } };

/** Every page under /[locale]/dev: open in a local `next dev`; on a build only to an admin, a 404 to anyone else (lib/dev-only.ts). */
export default async function DevLayout({ children }: { children: ReactNode }) {
  await requireDevTools();
  return children;
}
