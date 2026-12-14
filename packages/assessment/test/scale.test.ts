import { bandOf, bandRanges } from "@pylab/contracts";
import { describe, expect, it } from "vitest";
import { BANDS, bandAt, bandIndex, thetaToBand, thetaToScore } from "../src/index.ts";

describe("the theta and 10–90 scales", () => {
  it("puts the middle of each band on the middle of its range", () => {
    for (const band of BANDS) {
      const range = bandRanges[band];
      expect(thetaToScore(bandIndex(band))).toBe(Math.round((range.min + range.max) / 2));
      expect(thetaToBand(bandIndex(band))).toBe(band);
    }
  });

  it("is monotonic and clamped to 10..90", () => {
    let previous = -Infinity;
    for (let theta = -3; theta <= 7; theta += 0.1) {
      const score = thetaToScore(theta);
      expect(score).toBeGreaterThanOrEqual(previous);
      expect(score).toBeGreaterThanOrEqual(10);
      expect(score).toBeLessThanOrEqual(90);
      expect(thetaToBand(theta)).toBe(bandOf(score));
      previous = score;
    }
    expect(thetaToScore(-3)).toBe(10);
    expect(thetaToScore(7)).toBe(90);
  });

  it("crosses bands half-way between their centres", () => {
    expect(thetaToBand(0.4)).toBe("P1");
    expect(thetaToBand(0.6)).toBe("P2");
    expect(thetaToBand(3.6)).toBe("P5");
  });

  it("clamps band indices and refuses NaN", () => {
    expect(bandAt(-2)).toBe("P1");
    expect(bandAt(9)).toBe("P5");
    expect(bandAt(2.4)).toBe("P3");
    expect(() => thetaToScore(Number.NaN)).toThrow();
  });
});

describe("band edges on the 10–90 scale", () => {
  it("puts each edge score in the band of the PRD", () => {
    const edges: [number, string][] = [
      [10, "P1"],
      [25, "P1"],
      [26, "P2"],
      [42, "P2"],
      [43, "P3"],
      [58, "P3"],
      [59, "P4"],
      [75, "P4"],
      [76, "P5"],
      [90, "P5"],
    ];
    for (const [score, band] of edges) expect(bandOf(score)).toBe(band);
    for (let theta = -1; theta <= 5; theta += 0.01) expect(bandOf(thetaToScore(theta))).toBe(thetaToBand(theta));
  });
});
