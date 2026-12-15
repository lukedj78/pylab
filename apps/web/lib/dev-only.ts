import { notFound } from "next/navigation";

/**
 * The developer pages under /[locale]/dev (the showcase, the email previews) exist only in a local `next dev`: on every
 * build, production and preview deployments included, NODE_ENV is "production" and they answer 404.
 */
export function devToolsEnabled(env: string | undefined = process.env.NODE_ENV): boolean {
  return env === "development";
}

/** Called by the /dev layout before anything renders: a 404 anywhere but `next dev`. */
export function requireDevTools(env?: string): void {
  if (!devToolsEnabled(env)) notFound();
}
