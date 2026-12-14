import { describe, expect, it } from "vitest";
import { secondsToUtcMidnight, sendsMessage } from "./messages";

const req = (method: string, path: string) => new Request(`https://pylab.test${path}`, { method });

describe("sendsMessage", () => {
  it("counts a new session and a message to a session", () => {
    expect(sendsMessage(req("POST", "/eve/v1/session"))).toBe(true);
    expect(sendsMessage(req("POST", "/eve/v1/session/abc-123"))).toBe(true);
  });

  it("does not count reading, streaming or ending a session", () => {
    expect(sendsMessage(req("GET", "/eve/v1/session/abc-123/stream"))).toBe(false);
    expect(sendsMessage(req("POST", "/eve/v1/session/abc-123/cancel"))).toBe(false);
    expect(sendsMessage(req("POST", "/eve/v1/session/abc-123/end"))).toBe(false);
    expect(sendsMessage(req("GET", "/eve/v1/session/abc-123"))).toBe(false);
  });
});

describe("secondsToUtcMidnight", () => {
  it("counts down to the next UTC day", () => {
    expect(secondsToUtcMidnight(new Date("2026-12-11T23:00:00Z"))).toBe(3600);
    expect(secondsToUtcMidnight(new Date("2026-12-11T23:59:59.500Z"))).toBe(1);
  });
});
