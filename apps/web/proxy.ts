import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { splitLocale } from "./i18n/split-locale";
import { inMaintenance } from "./lib/maintenance";

const intl = createMiddleware(routing);

/** Signed-in areas. Everything else is public. The pages arrive once the boards are approved. */
export const PROTECTED = ["/app"];

/**
 * Optimistic check only: is there a session cookie at all? No database lookup, so signed-out visitors are sent to
 * sign-in before any render. A present cookie can still be expired or forged: the signed-in layout verifies it.
 */
export default function proxy(request: NextRequest) {
  const { locale, path } = splitLocale(request.nextUrl.pathname);
  // The maintenance window (MAINTENANCE_MODE=1): every page answers 503 with X3, so nobody lands on a half-updated app.
  if (inMaintenance() && path !== "/maintenance") {
    const response = NextResponse.rewrite(new URL(`/${locale}/maintenance`, request.url), { status: 503 });
    response.headers.set("Retry-After", "1800");
    return response;
  }
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  // A server action (Next-Action header) is not a page: redirected, the page could never learn that the session ended.
  // The action checks the session itself and answers "session", so the page keeps the code and asks to sign in (X6).
  if (isProtected && !getSessionCookie(request) && !request.headers.has("next-action")) {
    const signIn = new URL(`/${locale}/sign-in`, request.url);
    signIn.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(signIn);
  }
  return intl(request);
}

export const config = {
  // Every path except the API, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
