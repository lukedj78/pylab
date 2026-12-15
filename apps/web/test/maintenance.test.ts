import { describe, expect, it } from "vitest";
import { inMaintenance, maintenanceEnd } from "../lib/maintenance.ts";
import en from "../messages/en.json";
import it_ from "../messages/it.json";

describe("the maintenance window", () => {
  it("shows the end in Italian time, and nothing when none is set or it is no date", () => {
    expect(maintenanceEnd({ MAINTENANCE_UNTIL: "2026-12-14T21:30:00Z" }, "it")).toBe("22:30");
    expect(maintenanceEnd({}, "it")).toBeNull();
    expect(maintenanceEnd({ MAINTENANCE_UNTIL: "soon" }, "it")).toBeNull();
  });

  it("is on only with MAINTENANCE_MODE=1", () => {
    expect(inMaintenance({ MAINTENANCE_MODE: "1" })).toBe(true);
    expect(inMaintenance({ MAINTENANCE_MODE: "0" })).toBe(false);
    expect(inMaintenance({})).toBe(false);
  });
});

describe("the system pages' words", () => {
  it("are the same set in English and Italian", () => {
    expect(Object.keys(it_.System.error).sort()).toEqual(Object.keys(en.System.error).sort());
    expect(Object.keys(it_.System.notFound).sort()).toEqual(Object.keys(en.System.notFound).sort());
    expect(Object.keys(it_.System.maintenance).sort()).toEqual(Object.keys(en.System.maintenance).sort());
  });
});
