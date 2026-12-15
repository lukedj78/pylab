import { notFound } from "next/navigation";
import { canOpenAdmin } from "./admin-link";

/**
 * Who may open the developer pages under /[locale]/dev (the showcase, the email previews): everyone in a local
 * `next dev`; on a build (production and preview, NODE_ENV "production") only an admin, verified on the server with the
 * admin area's own check (lib/access.ts `adminAreas`). Anyone else, signed in or not, gets a 404, as if the pages did
 * not exist.
 */
export function devToolsAllowed(env: string | undefined, isAdmin: boolean): boolean {
  return env === "development" || isAdmin;
}

/** Called by the /dev layout and by each /dev page before anything renders. */
export async function requireDevTools(env: string | undefined = process.env.NODE_ENV): Promise<void> {
  if (env === "development") return;
  // Imported here, so a `next dev` never reads a session and the unit test needs no database.
  const { adminAreas } = await import("./access");
  if (!devToolsAllowed(env, canOpenAdmin(await adminAreas()))) notFound();
}
