import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type BrowserContext, test as base, type CDPSession, type Page } from "@playwright/test";

/**
 * `test` for the e2e files: the same as Playwright's, and with E2E_COVERAGE=1 it also records which client code the
 * browser ran (V8 coverage of Chromium, through the build's source maps). The server side is recorded by Node itself
 * (NODE_V8_COVERAGE in playwright.config.ts). `pnpm e2e:coverage` turns both into one report (scripts/e2e-coverage.mjs).
 */
export { expect } from "@playwright/test";

const enabled = process.env.E2E_COVERAGE === "1";
/** One JSON file per page, read back by scripts/e2e-coverage.mjs. */
export const clientCoverageDir = join(process.cwd(), "coverage", "e2e-client");

let counter = 0;

type ScriptCoverage = { url: string; scriptId: string; functions: Array<{ ranges: Array<{ count: number }> }> };

/**
 * Starts recording a page with V8's precise coverage; the returned function saves what it ran, once, and must run
 * before the page closes. Chromium forgets a document's coverage when the page navigates, so what ran so far is taken
 * when a navigation starts, not only at the end.
 */
async function record(context: BrowserContext, page: Page): Promise<() => Promise<void>> {
  let cdp: CDPSession;
  try {
    cdp = await context.newCDPSession(page);
    await cdp.send("Page.enable");
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  } catch {
    return async () => undefined; // the page closed before it could start: nothing to record
  }
  const taken: ScriptCoverage[] = [];
  let queue: Promise<void> = Promise.resolve();
  const take = (all: boolean) => {
    queue = queue.then(async () => {
      const { result } = (await cdp.send("Profiler.takePreciseCoverage").catch(() => ({ result: [] }))) as {
        result: ScriptCoverage[];
      };
      for (const script of result) {
        if (!script.url.includes("/_next/static/")) continue;
        // The counters restart after each take: a navigation's take keeps what ran, the last one the whole list.
        const functions = all ? script.functions : script.functions.filter((fn) => fn.ranges.some((r) => r.count > 0));
        if (functions.length > 0) taken.push({ ...script, functions });
      }
    });
    return queue;
  };
  const onNavigation = () => void take(false);
  (cdp as unknown as { on: (event: string, handler: () => void) => void }).on(
    "Page.frameStartedNavigating",
    onNavigation,
  );
  (cdp as unknown as { on: (event: string, handler: () => void) => void }).on(
    "Page.frameRequestedNavigation",
    onNavigation,
  );

  // The events above do not cover every kind of navigation: take what ran every quarter of a second as well.
  const timer = setInterval(() => void take(false), 250);

  let saved = false;
  const save = async () => {
    if (saved || page.isClosed()) return;
    saved = true;
    clearInterval(timer);
    await take(true);
    await cdp.detach().catch(() => undefined);
    if (taken.length === 0) return;
    await mkdir(clientCoverageDir, { recursive: true });
    counter += 1;
    await writeFile(join(clientCoverageDir, `${process.pid}-${counter}.json`), JSON.stringify(taken));
  };
  // A test closes its pages and contexts itself: save first, a closed page has nothing left to read.
  const close = page.close.bind(page);
  page.close = async (...args: Parameters<Page["close"]>) => {
    await save();
    return close(...args);
  };
  return save;
}

/** Records every page this context opens; the returned function saves the pages still open. */
function track(context: BrowserContext): () => Promise<void> {
  const saves: Promise<() => Promise<void>>[] = [];
  const watch = (page: Page) => {
    saves.push(record(context, page));
  };
  for (const page of context.pages()) watch(page);
  context.on("page", watch);
  const saveAll = async () => {
    for (const save of await Promise.all(saves)) await save();
  };
  const close = context.close.bind(context);
  context.close = async (...args: Parameters<BrowserContext["close"]>) => {
    await saveAll();
    return close(...args);
  };
  return saveAll;
}

const savers = new WeakMap<BrowserContext, () => Promise<void>>();

export const test = enabled
  ? base.extend({
      // Contexts a test opens itself (browser.newContext) are recorded too.
      browser: async ({ browser }, use) => {
        const opened: Array<() => Promise<void>> = [];
        const original = browser.newContext.bind(browser);
        (browser as Browser).newContext = async (...args: Parameters<Browser["newContext"]>) => {
          const context = await original(...args);
          opened.push(track(context));
          return context;
        };
        await use(browser);
        browser.newContext = original;
        await Promise.all(opened.map((save) => save()));
      },
      context: async ({ context }, use) => {
        savers.set(context, track(context));
        await use(context);
      },
      // The page is saved before it is closed: a closed page has no coverage left to read.
      page: async ({ page, context }, use) => {
        await use(page);
        await savers.get(context)?.();
      },
    })
  : base;
