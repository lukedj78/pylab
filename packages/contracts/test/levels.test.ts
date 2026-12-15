import { describe, expect, it } from "vitest";
import {
  bandOf,
  bandRanges,
  bandSchema,
  itemKindSchema,
  itemKinds,
  learningPathSchema,
  pathBands,
  SCALE_MAX,
  SCALE_MIN,
} from "../src/levels.ts";

describe("the P1–P5 scale", () => {
  it("covers 10–90 with contiguous bands", () => {
    const bands = bandSchema.options;
    expect(bandRanges[bands[0]].min).toBe(SCALE_MIN);
    expect(bandRanges[bands[bands.length - 1]].max).toBe(SCALE_MAX);
    for (let i = 1; i < bands.length; i++) {
      expect(bandRanges[bands[i]].min).toBe(bandRanges[bands[i - 1]].max + 1);
    }
  });

  it("places every score in its band, clamping outside the scale", () => {
    expect(bandOf(0)).toBe("P1");
    expect(bandOf(25)).toBe("P1");
    expect(bandOf(25.6)).toBe("P2");
    expect(bandOf(42)).toBe("P2");
    expect(bandOf(43)).toBe("P3");
    expect(bandOf(75)).toBe("P4");
    expect(bandOf(76)).toBe("P5");
    expect(bandOf(120)).toBe("P5");
    expect(() => bandOf(Number.NaN)).toThrow();
  });

  it("splits a path into its two bands", () => {
    expect(pathBands("P2_P3")).toEqual({ from: "P2", to: "P3" });
  });

  it("closes the ladder with the top path, which leads to the band it starts from", () => {
    expect(learningPathSchema.options.at(-1)).toBe("P5_TOP");
    expect(pathBands("P4_P5")).toEqual({ from: "P4", to: "P5" });
    expect(pathBands("P5_TOP")).toEqual({ from: "P5", to: "P5" });
  });

  it("marks every item kind, and only the closed ones without tests", () => {
    for (const kind of itemKindSchema.options) expect(itemKinds[kind]).toBeDefined();
    expect(itemKinds.code_exercise.marking).toBe("tests");
    expect(itemKinds.predict_output).toEqual({ skill: "read_code", marking: "closed" });
  });
});
