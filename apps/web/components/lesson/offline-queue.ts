import type { BrowserRun } from "@pylab/services";

/**
 * Checks made offline (#22, #54, PRD decision 7): Python graded them in the browser, and they are saved once the network
 * is back. One entry per person and item, the latest check winning; kept in this browser, so a reload does not lose
 * them, and tied to the person who made them, so on a shared computer nobody else's session ever sends them. As every
 * practice check graded in the browser, they count for practice, never for the exam (PRD decision 6). Items with
 * hidden tests are never queued: only the server can check them.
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
