import { type Band, bandOf, bandRanges, bandSchema, SCALE_MAX, SCALE_MIN } from "@pylab/contracts";

/**
 * The engine's ability scale and the product's 10–90 scale.
 *
 * The engine measures ability `theta` in band steps: 0 = P1 … 4 = P5, so an item of band Pk has difficulty k - 1.
 * The learner sees a score on the 10–90 scale (PRD §Solution overview, 1). Theta maps to it linearly between the
 * centres of the bands (P1 17.5, P2 34, P3 50.5, P4 67, P5 83), extended past P1 and P5 and clamped to the scale, so
 * a theta on the middle of a band lands on the middle of its range and the band is always `bandOf(score)`.
 */

export const BANDS: readonly Band[] = bandSchema.options;
export const LOWEST_BAND_INDEX = 0;
export const HIGHEST_BAND_INDEX = BANDS.length - 1;

/** The difficulty of a band on the theta scale: P1 = 0 … P5 = 4. */
export function bandIndex(band: Band): number {
  return BANDS.indexOf(band);
}

/** The band at an index, clamped to P1..P5. */
export function bandAt(index: number): Band {
  const clamped = Math.min(HIGHEST_BAND_INDEX, Math.max(LOWEST_BAND_INDEX, Math.round(index)));
  return BANDS[clamped] as Band;
}

const CENTRES: readonly number[] = BANDS.map((band) => (bandRanges[band].min + bandRanges[band].max) / 2);

/** A theta on the 10–90 scale, whole and clamped. */
export function thetaToScore(theta: number): number {
  if (Number.isNaN(theta)) throw new Error("thetaToScore: theta is NaN");
  const lower = Math.min(HIGHEST_BAND_INDEX - 1, Math.max(0, Math.floor(theta)));
  const from = CENTRES[lower] as number;
  const to = CENTRES[lower + 1] as number;
  const score = from + (theta - lower) * (to - from);
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(score)));
}

/** The band a theta falls in, through its score: the same answer the 10–90 scale gives. */
export function thetaToBand(theta: number): Band {
  return bandOf(thetaToScore(theta));
}
