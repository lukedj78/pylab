/** Better Auth error codes the screens explain; anything else falls back to a generic message. */
const KNOWN = ["INVALID_OTP", "OTP_EXPIRED", "TOO_MANY_ATTEMPTS", "INVITE_ONLY"] as const;
export type AuthErrorKey =
  | (typeof KNOWN)[number]
  | "PASSKEY_FAILED"
  | "INVITE_INVALID"
  | "EMAIL_INVALID"
  | "TOO_MANY_REQUESTS"
  | "GENERIC";

export function authErrorKey(error: { code?: string | undefined; status?: number } | null | undefined): AuthErrorKey {
  if (!error) return "GENERIC";
  if (error.status === 429) return "TOO_MANY_REQUESTS";
  return (KNOWN as readonly string[]).includes(error.code ?? "") ? (error.code as AuthErrorKey) : "GENERIC";
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The check the forms make before calling the server, so a typo gets its message at once. */
export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}
