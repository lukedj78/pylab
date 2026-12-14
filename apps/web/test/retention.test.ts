import { describe, expect, it, vi } from "vitest";
import { retentionDays } from "../lib/retention";

describe("retentionDays", () => {
  it("is 180 days when unset or empty, and off only when asked", () => {
    expect(retentionDays({})).toBe(180);
    expect(retentionDays({ DATA_RETENTION_DAYS: "  " })).toBe(180);
    expect(retentionDays({ DATA_RETENTION_DAYS: "off" })).toBeNull();
  });

  it("reads a whole number of days from 30 up", () => {
    expect(retentionDays({ DATA_RETENTION_DAYS: "180" })).toBe(180);
    expect(retentionDays({ DATA_RETENTION_DAYS: "30" })).toBe(30);
  });

  it("refuses values that could remove recent work", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const bad of ["0", "7", "29", "-90", "9O", "90.5", "1e3"]) {
      expect(retentionDays({ DATA_RETENTION_DAYS: bad })).toBeNull();
    }
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
