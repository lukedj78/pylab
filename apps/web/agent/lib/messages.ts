/**
 * Which requests to the eve channel send the person's message: `POST /eve/v1/session` (a new session with its first
 * message) and `POST /eve/v1/session/:id` (one more message). Reading a session, its stream, or ending it is not.
 */
export function sendsMessage(request: Request): boolean {
  if (request.method !== "POST") return false;
  return /\/v1\/session(\/[^/]+)?\/?$/.test(new URL(request.url).pathname);
}

/** Seconds until the daily caps reset, at midnight UTC (the Retry-After of a refused message). */
export function secondsToUtcMidnight(now: Date = new Date()): number {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}
