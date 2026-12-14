import { describe, expect, it } from "vitest";
import { accessOf, billingVisible } from "../src/index.ts";

describe("access in the invite-only beta", () => {
  it("entitles every signed-in person for free without touching the database", async () => {
    const broken = new Proxy(
      {},
      {
        get: () => {
          throw new Error("no database in beta");
        },
      },
    );
    const e = await accessOf({ userId: "user-a" }, { mode: "beta", db: broken as never });
    expect(e).toMatchObject({ access: true, reason: "beta", plan: null });
  });

  it("hides billing in beta and shows it only once subscriptions open", () => {
    expect(billingVisible("beta")).toBe(false);
    expect(billingVisible("subscription")).toBe(true);
  });
});
