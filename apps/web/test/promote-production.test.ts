import { describe, expect, it } from "vitest";

// A plain .mjs script, run by the deploy workflow.
const { decide, newestGreen } = await import("../scripts/promote-production.mjs");

/** main's history, oldest first: a ← b ← c. */
const order = ["a", "b", "c"];
const isAncestor = (x: string, y: string) =>
  order.includes(x) && order.includes(y) && order.indexOf(x) <= order.indexOf(y);

describe("the full-suite run production follows", () => {
  it("takes the newest of the night's and the on-request runs", () => {
    expect(
      newestGreen([
        { head_sha: "a", created_at: "2026-12-15T01:00:00Z" },
        { head_sha: "b", created_at: "2026-12-15T14:00:00Z" },
      ]),
    ).toBe("b");
  });

  it("has none before the first green full run", () => {
    expect(newestGreen([])).toBeNull();
  });
});

describe("the hourly production promotion", () => {
  it("does nothing until a commit on main has passed the full suite", () => {
    expect(decide({ target: null, production: "a", isAncestor }).action).toBe("skip");
  });

  it("deploys the candidate the first time, when there is no production marker yet", () => {
    expect(decide({ target: "b", production: null, isAncestor })).toMatchObject({
      action: "push",
      reason: "first deploy, at b",
    });
  });

  it("does not deploy again when production already has the newest green commit", () => {
    expect(decide({ target: "b", production: "b", isAncestor }).action).toBe("skip");
  });

  it("moves production forward to a newer green commit", () => {
    expect(decide({ target: "c", production: "a", isAncestor })).toMatchObject({
      action: "push",
      reason: "deploy c (production is at a)",
    });
  });

  it("never moves production back, e.g. after a hotfix deployed main's head early", () => {
    expect(decide({ target: "b", production: "c", isAncestor }).action).toBe("skip");
  });

  it("fails when production is not on main's history, for a person to look at", () => {
    expect(decide({ target: "c", production: "x", isAncestor }).action).toBe("fail");
  });
});
