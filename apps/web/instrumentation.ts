import type { Instrumentation } from "next";

/**
 * Runs once when a server instance starts. On the Node.js runtime it makes the `ai_usage` table the spend ledger:
 * every metered model call of this instance is written there, and the monthly budget reads the total that every
 * instance shares. The database is opened on the first call, so `next build` needs none.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { installDatabaseSpendLedger } = await import("@pylab/services");
  installDatabaseSpendLedger();
}

/** Every server error Next.js catches: one `[server-error]` log line, and the alert webhook when set (lib/error-report). */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { reportServerError } = await import("./lib/error-report");
  await reportServerError(error, request, context);
};
