import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyticsFromEnv,
  consoleAnalytics,
  memoryAnalytics,
  noAnalytics,
  setAnalyticsAdapter,
  trackProductEvent,
} from "../src/index.ts";

afterEach(() => {
  setAnalyticsAdapter(undefined);
  vi.restoreAllMocks();
});

describe("analytics port", () => {
  it("chooses the adapter from ANALYTICS_PROVIDER: console by default, none on request", () => {
    expect(analyticsFromEnv({})).toBe(consoleAnalytics);
    expect(analyticsFromEnv({ ANALYTICS_PROVIDER: "console" })).toBe(consoleAnalytics);
    expect(analyticsFromEnv({ ANALYTICS_PROVIDER: " None " })).toBe(noAnalytics);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(analyticsFromEnv({ ANALYTICS_PROVIDER: "mixpanel" })).toBe(consoleAnalytics);
  });

  it("hands the event to the adapter in use, tied to the user id", async () => {
    const memory = memoryAnalytics();
    setAnalyticsAdapter(memory);
    await trackProductEvent("session_completed", "user-a", { sessionId: "s-1", seconds: 900, first: true });
    expect(memory.events).toMatchObject([
      { event: "session_completed", distinctId: "user-a", properties: { sessionId: "s-1", seconds: 900, first: true } },
    ]);
  });

  it("never throws, and logs only the error's name when the adapter fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    setAnalyticsAdapter({
      name: "broken",
      capture: async () => {
        throw new TypeError("secret detail");
      },
    });
    await expect(
      trackProductEvent("page_view", null, { path: "/en", referrer: null, locale: "en" }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith("[analytics] broken failed on page_view (TypeError)");
  });

  it("the console adapter writes one JSON line", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    setAnalyticsAdapter(consoleAnalytics);
    await trackProductEvent("subscription_started", "user-a", { plan: "monthly", trial: true, status: "trialing" });
    const line = JSON.parse(String(info.mock.calls[0]?.[0]));
    expect(line).toMatchObject({
      kind: "product_event",
      event: "subscription_started",
      userId: "user-a",
      plan: "monthly",
    });
  });
});
