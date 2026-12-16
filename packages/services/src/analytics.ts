import { aiTrackEventSchemas, type ProductEventName, type ProductEvents } from "@pylab/contracts";

/**
 * Product analytics behind one port. Services fire events with `trackProductEvent`; where they go is the
 * adapter's business. No provider is wired yet: the adapter is chosen by `ANALYTICS_PROVIDER`, `console` (default: one
 * structured log line per event, readable in the Vercel logs) or `none`. Adding a provider (PostHog, see the PR) means
 * one more adapter here and one more value of the variable; no caller changes.
 */

export type CapturedEvent = {
  event: ProductEventName;
  /** The person's user id; null for a signed-out visitor (traffic only). Never an email or a name. */
  distinctId: string | null;
  properties: Record<string, unknown>;
  at: Date;
};

export interface AnalyticsAdapter {
  readonly name: string;
  /** Must not throw for a provider outage: an event is never worth a failed request. Errors are caught anyway. */
  capture(event: CapturedEvent): void | Promise<void>;
}

export type TrackProductEvent = <E extends ProductEventName>(
  event: E,
  userId: string | null,
  properties: ProductEvents[E],
) => Promise<void>;

/** One JSON line per event. */
export const consoleAnalytics: AnalyticsAdapter = {
  name: "console",
  capture({ event, distinctId, properties, at }) {
    console.info(
      JSON.stringify({ kind: "product_event", event, userId: distinctId, at: at.toISOString(), ...properties }),
    );
  },
};

export const noAnalytics: AnalyticsAdapter = { name: "none", capture() {} };

/** In-memory adapter for tests: every captured event, in order. */
export function memoryAnalytics(): AnalyticsAdapter & { events: CapturedEvent[] } {
  const events: CapturedEvent[] = [];
  return { name: "memory", events, capture: (event) => void events.push(event) };
}

export function analyticsFromEnv(source: Record<string, string | undefined> = process.env): AnalyticsAdapter {
  const provider = (source.ANALYTICS_PROVIDER ?? "").trim().toLowerCase();
  if (provider === "none") return noAnalytics;
  if (provider === "" || provider === "console") return consoleAnalytics;
  console.warn(`[analytics] unknown ANALYTICS_PROVIDER "${provider}": events go to the console`);
  return consoleAnalytics;
}

const g = globalThis as unknown as { __pylabAnalytics?: AnalyticsAdapter };

/** The adapter in use, read from the environment on first use. */
export function analyticsAdapter(): AnalyticsAdapter {
  g.__pylabAnalytics ??= analyticsFromEnv();
  return g.__pylabAnalytics;
}

/** Replaces the adapter (tests, or an app that builds its own). Returns the previous one. */
export function setAnalyticsAdapter(adapter: AnalyticsAdapter | undefined): AnalyticsAdapter | undefined {
  const previous = g.__pylabAnalytics;
  g.__pylabAnalytics = adapter;
  return previous;
}

/**
 * Fires a product event. Never throws: a failing adapter is logged by error name only (no properties, which could
 * one day hold something private) and the caller goes on.
 */
export const trackProductEvent: TrackProductEvent = async (event, userId, properties) => {
  const adapter = analyticsAdapter();
  // The AI track's events have strict contracts (#21): a property nobody planned is dropped with the event, by name.
  const schema = (
    aiTrackEventSchemas as Partial<Record<ProductEventName, { safeParse(value: unknown): { success: boolean } }>>
  )[event];
  if (schema && !schema.safeParse(properties).success) {
    console.warn(`[analytics] ${event} has properties outside its contract: not recorded`);
    return;
  }
  try {
    await adapter.capture({ event, distinctId: userId, properties: { ...properties }, at: new Date() });
  } catch (error) {
    console.warn(`[analytics] ${adapter.name} failed on ${event} (${error instanceof Error ? error.name : "error"})`);
  }
};
