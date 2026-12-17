import type { BrowserRun, CheckOutcome } from "@pylab/services";

/**
 * Checks made offline (#22, #54, PRD decision 7): Python ran their visible tests in the browser, a preview that is kept
 * and sent once the network is back. A failed test is recorded as it is; when every visible test passed, the server
 * reruns all the tests then and only that run marks the item as solved (decision 6). One entry per person and item,
 * the latest check winning; kept in this browser, so a reload does not lose them, and tied to the person who made
 * them, so on a shared computer nobody else's session ever sends them. Items with hidden tests are never queued.
 */
export type PendingCheck = {
  readonly learnerId: string;
  readonly lessonId: string;
  readonly itemId: string;
  readonly code: string;
  readonly browser: BrowserRun;
};

const KEY = "pylab:pending-checks";

function all(): PendingCheck[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as PendingCheck[]) : [];
  } catch {
    return [];
  }
}

function save(checks: readonly PendingCheck[]) {
  try {
    if (checks.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(checks));
  } catch {
    // Storage full or off: the check stays on screen, unsaved.
  }
}

const same = (a: PendingCheck, b: Pick<PendingCheck, "learnerId" | "itemId">) =>
  a.learnerId === b.learnerId && a.itemId === b.itemId;

/** This person's queued checks, oldest first. */
export function pendingChecks(learnerId: string): PendingCheck[] {
  return all().filter((entry) => entry.learnerId === learnerId);
}

export function queueCheck(check: PendingCheck) {
  save([...all().filter((entry) => !same(entry, check)), check]);
}

/**
 * What became of one check: saved (or refused for good) leaves the queue; `skip` keeps it for the next time and goes on
 * with the others; `stop` (no network, no session) keeps it and the rest.
 */
export type SendResult = "saved" | "skip" | "stop";

let running: Promise<void> | null = null;

/**
 * Sends this person's queued checks, oldest first, one run at a time: a run asked for while one is going waits for it
 * and then starts afresh, so no check is ever sent twice at once.
 */
export function flushChecks(learnerId: string, send: (check: PendingCheck) => Promise<SendResult>): Promise<void> {
  const previous = running ?? Promise.resolve();
  const run = previous.then(async () => {
    for (const check of pendingChecks(learnerId)) {
      const result = await send(check);
      if (result === "stop") break;
      if (result === "skip") continue;
      // A newer check of the same item, queued meanwhile, stays.
      save(all().filter((entry) => !(same(entry, check) && entry.code === check.code)));
    }
  });
  running = run.finally(() => {
    if (running === run) running = null;
  });
  return run;
}

/**
 * What the server answered to a queued check, told to the exercise on screen (if it is still the one the check was
 * made on) so a preview made offline is replaced by the real result, or by the reason there is none yet.
 */
export const CHECK_CONFIRMED = "pylab:check-confirmed";
export type CheckConfirmed = {
  readonly itemId: string;
  readonly code: string;
  readonly outcome: CheckOutcome | null;
  readonly error: "limit" | "failed" | null;
};

export function announceConfirmed(detail: CheckConfirmed) {
  window.dispatchEvent(new CustomEvent<CheckConfirmed>(CHECK_CONFIRMED, { detail }));
}
