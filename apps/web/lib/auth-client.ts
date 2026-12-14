"use client";
import { passkeyClient } from "@better-auth/passkey/client";
import { ac, roles } from "@pylab/auth/access";
import { adminClient, emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/**
 * Same-origin client: the API lives at /api/auth on this app. No passwords: a passkey, or a six-digit code by email.
 * The admin plugin's client drives the Users page; every call is checked on the server against the caller's role.
 */
export const authClient = createAuthClient({
  plugins: [emailOTPClient(), passkeyClient(), adminClient({ ac, roles })],
});

/** The header that tells the server the page's language, so the code email matches it (@pylab/auth, LOCALE_HEADER). */
export const LOCALE_HEADER = "x-pylab-locale";

/** True where the browser can make and use a passkey at all (WebAuthn). */
export function passkeysSupported(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}

/** Asks Better Auth to email a sign-in code, in the page's language. */
export function sendCode(email: string, locale: string) {
  return authClient.emailOtp.sendVerificationOtp({
    email,
    type: "sign-in",
    fetchOptions: { headers: { [LOCALE_HEADER]: locale } },
  });
}
