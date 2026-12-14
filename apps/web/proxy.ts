import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { splitLocale } from "./i18n/split-locale";

const intl = createMiddleware(routing);

/** Signed-in areas. Everything else is public. The pages arrive once the boards are approved. */
export const PROTECTED = ["/app"];

/**
 * Optimistic check only: is there a session cookie at all? No database lookup, so signed-out visitors are sent to
 * sign-in before any render. A present cookie can still be expired or forged: the signed-in layout verifies it.
 */
export default function proxy(request: NextRequest) {
  const { locale, path } = splitLocale(request.nextUrl.pathname);
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  if (isProtected && !getSessionCookie(request)) {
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
