import type { Band, Skill } from "@pylab/contracts";
import { type AssessmentItem, BANDS, bandIndex, probabilityCorrect, type Rng } from "../src/index.ts";

/** A synthetic bank: `perBand` items per band for each skill; closed skills have four options, code skills none. */
export function syntheticBank(
  perBand = 8,
  skills: readonly Skill[] = ["concepts", "read_code", "debug", "write_code"],
) {
  const bank: AssessmentItem[] = [];
  for (const skill of skills) {
    for (const band of BANDS) {
      for (let n = 1; n <= perBand; n += 1) {
        const closed = skill === "concepts" || skill === "read_code";
        bank.push({ id: `${skill}-${band}-${n}`, skill, band, ...(closed ? { options: 4 } : {}) });
      }
    }
  }
  return bank;
}

/** A simulated learner of a true ability: answers with the model's probability, their ability jittered per item. */
export function simulatedLearner(theta: number, rng: Rng, jitter = 0.3) {
  return (item: AssessmentItem) => {
    const offset = (rng() * 2 - 1) * jitter;
    const p = probabilityCorrect(theta + offset, item);
    return rng() < p;
  };
}

export const bandTheta = (band: Band) => bandIndex(band);
