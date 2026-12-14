import { MILESTONE_IDS } from "@pylab/progress-policy";
import { describe, expect, it } from "vitest";
import { milestoneParts } from "../components/milestones/milestone-text.ts";
import en from "../messages/en.json";
import it_ from "../messages/it.json";

describe("milestone words", () => {
  it("splits a level key into its id and band, and leaves the others alone", () => {
    expect(milestoneParts("level-P3")).toEqual({ id: "level", band: "P3" });
    expect(milestoneParts("first-run")).toEqual({ id: "first-run", band: null });
  });

  it.each([
    ["en", en],
    ["it", it_],
  ] as const)("names and explains every milestone in %s", (_lang, messages) => {
    for (const id of MILESTONE_IDS) {
      expect(messages.Milestones.names[id]).toBeTruthy();
      expect(messages.Milestones.howTo[id]).toBeTruthy();
    }
  });
});
