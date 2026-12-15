import { describe, expect, it, vi } from "vitest";
import { buildServerErrorReport, reportServerError, shouldAlert } from "../lib/error-report";

const request = { path: "/it/app/session?answer=secret", method: "POST" };
const context = { routePath: "/[locale]/app/session", routeType: "action" };

describe("buildServerErrorReport", () => {
  it("keeps the route, the digest and the top frames, and drops the query string", () => {
    const error = Object.assign(new Error("boom"), { digest: "123456" });
    const report = buildServerErrorReport(error, request, context, new Date("2026-12-12T00:00:00Z"));
    expect(report).toMatchObject({
      at: "2026-12-12T00:00:00.000Z",
      digest: "123456",
      route: "/[locale]/app/session",
      kind: "action",
      method: "POST",
      path: "/it/app/session",
      name: "Error",
      message: "boom",
    });
    expect(report.stack.length).toBeGreaterThan(0);
    expect(report.stack.length).toBeLessThanOrEqual(6);
    expect(JSON.stringify(report)).not.toContain("secret");
  });

  it("cuts a long message and accepts a thrown non-Error", () => {
    expect(buildServerErrorReport(new Error("x".repeat(1000)), request, context).message).toHaveLength(301);
    expect(buildServerErrorReport("plain", request, context).message).toBe("plain");
    expect(buildServerErrorReport(42, request, context).digest).toBeNull();
  });
});

describe("buildServerErrorReport message", () => {
  it("never carries an email address, a long number or a quoted value", () => {
    const error = new Error(
      'duplicate key for "ada@example.com": code 123456 (Key (email)=(ada@example.com)) value=\'print("secret")\'',
    );
    const { message } = buildServerErrorReport(error, request, context);
    expect(message).not.toMatch(/ada@example\.com|123456|secret/);
    expect(message).toContain("duplicate key for");
  });
});

describe("shouldAlert", () => {
  it("sends one alert per digest per minute", () => {
    const report = buildServerErrorReport(Object.assign(new Error("a"), { digest: "d-throttle" }), request, context);
    expect(shouldAlert(report, 1_000)).toBe(true);
    expect(shouldAlert(report, 30_000)).toBe(false);
    expect(shouldAlert(report, 62_000)).toBe(true);
  });
});

describe("reportServerError", () => {
  it("logs one line and posts nothing without a webhook", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const send = vi.fn();
    await reportServerError(new Error("no hook"), request, context, {}, send as unknown as typeof fetch);
    expect(send).not.toHaveBeenCalled();
    expect(log.mock.calls[0]?.[0]).toMatch(/^\[server-error\] \{/);
    log.mockRestore();
  });

  it("posts a compact report to the webhook when set", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await reportServerError(
      Object.assign(new Error("with hook"), { digest: "d-hook" }),
      request,
      context,
      { ERROR_ALERT_WEBHOOK_URL: "https://hooks.example/x", VERCEL_ENV: "production" },
      send as unknown as typeof fetch,
    );
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://hooks.example/x");
    const body = JSON.parse(String(init.body));
    expect(body.text).toContain("PyLab (production) action error on /[locale]/app/session");
    expect(body.text).toContain("d-hook");
    expect(body.report.path).toBe("/it/app/session");
    log.mockRestore();
  });

  it("never throws when the webhook fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const send = vi.fn().mockRejectedValue(new Error("network"));
    await expect(
      reportServerError(
        new Error("hook down"),
        request,
        context,
        { ERROR_ALERT_WEBHOOK_URL: "https://hooks.example/x" },
        send as unknown as typeof fetch,
      ),
    ).resolves.toBeUndefined();
    log.mockRestore();
  });
});
