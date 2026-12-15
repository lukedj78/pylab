/**
 * Error monitoring without a third-party account (pre-deploy, issue infra-setup): every server error Next.js catches
 * (render, route handler, server action, proxy) is written as one `[server-error]` JSON line, so the Vercel logs can
 * be searched and alerted on. With ERROR_ALERT_WEBHOOK_URL set, the same compact report is also POSTed there (a Slack
 * or Discord incoming webhook, or any endpoint that takes JSON), at most once per digest per instance and minute.
 *
 * What a report carries: the route, its kind, the method, the path without the query string, the error's name,
 * message (emails, long numbers and quoted values replaced; cut at 300 characters) and digest (the code the error page shows the person), and the top stack frames. Never
 * headers, cookies, the query string or request bodies: the learner's code is personal data.
 */
export type ServerErrorReport = {
  at: string;
  digest: string | null;
  route: string;
  kind: string;
  method: string;
  path: string;
  name: string;
  message: string;
  stack: string[];
};

type ErrorContext = { routePath: string; routeType: string };
type ErrorRequest = { path: string; method: string };

const MESSAGE_MAX = 300;

/**
 * A query or validation error can print what the learner sent (an email, a code, a quoted value): the message keeps
 * its words and loses those. Emails, runs of four digits or more, and anything in quotes become placeholders.
 */
export function redactMessage(message: string): string {
  return message
    .replace(/[^\s@"'()]+@[^\s@"'()]+/g, "[email]")
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "[value]")
    .replace(/\d{4,}/g, "[number]")
    .replace(/\([^()]*\)=\([^()]*\)/g, "[value]");
}
const STACK_FRAMES = 6;

export function buildServerErrorReport(
  error: unknown,
  request: ErrorRequest,
  context: ErrorContext,
  now: Date = new Date(),
): ServerErrorReport {
  const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : "non-Error thrown");
  const digest = (error as { digest?: unknown } | null)?.digest;
  return {
    at: now.toISOString(),
    digest: typeof digest === "string" ? digest : null,
    route: context.routePath,
    kind: context.routeType,
    method: request.method,
    path: request.path.split("?")[0] ?? request.path,
    name: err.name,
    message: cut(redactMessage(err.message)),
    stack: (err.stack ?? "")
      .split("\n")
      .slice(1, 1 + STACK_FRAMES)
      .map((line) => line.trim())
      .filter(Boolean),
  };
}

function cut(message: string): string {
  return message.length > MESSAGE_MAX ? `${message.slice(0, MESSAGE_MAX)}…` : message;
}

const lastSent = new Map<string, number>();
const THROTTLE_MS = 60_000;

/** Whether this report should go to the webhook now (one per digest, or route + message, per minute). */
export function shouldAlert(report: ServerErrorReport, nowMs: number = Date.now()): boolean {
  const key = report.digest ?? `${report.route}:${report.message}`;
  const previous = lastSent.get(key);
  if (previous !== undefined && nowMs - previous < THROTTLE_MS) return false;
  lastSent.set(key, nowMs);
  if (lastSent.size > 500) lastSent.delete(lastSent.keys().next().value as string);
  return true;
}

export async function reportServerError(
  error: unknown,
  request: ErrorRequest,
  context: ErrorContext,
  env: Record<string, string | undefined> = process.env,
  send: typeof fetch = fetch,
): Promise<void> {
  const report = buildServerErrorReport(error, request, context);
  console.error(`[server-error] ${JSON.stringify(report)}`);
  const url = env.ERROR_ALERT_WEBHOOK_URL?.trim();
  if (!url || !shouldAlert(report)) return;
  const where = env.VERCEL_ENV ?? env.NODE_ENV ?? "unknown";
  const text = `PyLab (${where}) ${report.kind} error on ${report.route}: ${report.name}: ${report.message}${
    report.digest ? ` (digest ${report.digest})` : ""
  }`;
  try {
    await send(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // `text` for Slack, `content` for Discord; the full report for anything else.
      body: JSON.stringify({ text, content: text, report }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (sendError) {
    console.error("[server-error] alert webhook failed", sendError instanceof Error ? sendError.message : sendError);
  }
}
