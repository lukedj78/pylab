import { describe, expect, it } from "vitest";
import {
  type AdaptiveResponse,
  type AssessmentItem,
  bandIndex,
  CODE_GUESS,
  createSeededRng,
  DEFAULT_ADAPTIVE_CONFIG,
  estimateAbility,
  guessOf,
  type ItemMemory,
  nextStep,
  probabilityCorrect,
  selectNextItem,
  stopReason,
} from "../src/index.ts";
import { simulatedLearner, syntheticBank } from "./helpers.ts";

const bank = syntheticBank();

function run(skill: AssessmentItem["skill"], answer: (item: AssessmentItem) => boolean, seed = 1, memory?: ItemMemory) {
  const rng = createSeededRng(seed);
  const responses: AdaptiveResponse[] = [];
  const served: AssessmentItem[] = [];
  for (;;) {
    const step = nextStep(bank, skill, responses, rng, DEFAULT_ADAPTIVE_CONFIG, memory);
    if (step.done) return { ...step, responses, served };
    served.push(step.item);
    responses.push({ itemId: step.item.id, correct: answer(step.item) });
  }
}

describe("the item model", () => {
  it("guesses a quarter on four options and almost never on tests", () => {
    expect(guessOf({ id: "a", skill: "concepts", band: "P1", options: 4 })).toBe(0.25);
    expect(guessOf({ id: "b", skill: "write_code", band: "P1" })).toBe(CODE_GUESS);
  });

  it("gives an even chance above the guess at the item's own band", () => {
    const item: AssessmentItem = { id: "c", skill: "write_code", band: "P3" };
    expect(probabilityCorrect(bandIndex("P3"), item)).toBeCloseTo(CODE_GUESS + (1 - CODE_GUESS) / 2);
    expect(probabilityCorrect(4, item)).toBeGreaterThan(probabilityCorrect(1, item));
  });
});

describe("the adaptive run", () => {
  it("starts on P2, the prior, and climbs after a right answer and drops after a wrong one", () => {
    const rng = createSeededRng(3);
    const first = selectNextItem(bank, "concepts", [], rng);
    expect(first?.band).toBe("P2");
    const up = selectNextItem(bank, "concepts", [{ itemId: first?.id ?? "", correct: true }], rng);
    expect(bandIndex(up?.band ?? "P1")).toBeGreaterThan(bandIndex("P2"));
    const down = selectNextItem(bank, "concepts", [{ itemId: first?.id ?? "", correct: false }], rng);
    expect(down?.band).toBe("P1");
  });

  it("takes 6 to 10 items, never repeats one, and stays in the skill", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = createSeededRng(seed * 7);
      const learner = simulatedLearner(rng() * 4, rng);
      const result = run("read_code", learner, seed);
      expect(result.responses.length).toBeGreaterThanOrEqual(6);
      expect(result.responses.length).toBeLessThanOrEqual(10);
      expect(new Set(result.served.map((item) => item.id)).size).toBe(result.served.length);
      expect(result.served.every((item) => item.skill === "read_code")).toBe(true);
    }
  });

  it("is deterministic for the same seed and answers", () => {
    const answer = (item: AssessmentItem) => bandIndex(item.band) <= 2;
    expect(run("debug", answer, 11).served.map((item) => item.id)).toEqual(
      run("debug", answer, 11).served.map((item) => item.id),
    );
  });

  it("ends within one band of the true band for nearly every simulated learner", () => {
    for (const skill of ["concepts", "write_code"] as const) {
      let within = 0;
      let exact = 0;
      const runs = 300;
      for (let seed = 1; seed <= runs; seed += 1) {
        const rng = createSeededRng(seed * 13 + (skill === "concepts" ? 0 : 5));
        const trueIndex = seed % 5;
        const result = run(skill, simulatedLearner(trueIndex, rng), seed);
        const distance = Math.abs(bandIndex(result.estimate.band) - trueIndex);
        if (distance <= 1) within += 1;
        if (distance === 0) exact += 1;
      }
      expect(within / runs).toBeGreaterThan(0.93);
      expect(exact / runs).toBeGreaterThan(0.5);
    }
  }, 60_000);

  it("puts a learner who gets nothing right in P1 and one who gets everything right in P5", () => {
    expect(run("write_code", () => false).estimate.band).toBe("P1");
    expect(run("write_code", () => true).estimate.band).toBe("P5");
  });

  it("stops when the skill's items run out", () => {
    const small: AssessmentItem[] = [
      { id: "s1", skill: "concepts", band: "P1", options: 4 },
      { id: "s2", skill: "concepts", band: "P2", options: 4 },
    ];
    const rng = createSeededRng(1);
    const responses: AdaptiveResponse[] = [];
    for (;;) {
      const step = nextStep(small, "concepts", responses, rng);
      if (step.done) {
        expect(step.reason).toBe("bank-exhausted");
        break;
      }
      responses.push({ itemId: step.item.id, correct: true });
    }
    expect(responses).toHaveLength(2);
  });

  it("stops on a stable band before the cap when the answers agree", () => {
    const answer = (item: AssessmentItem) => bandIndex(item.band) <= 1;
    const reasons = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) reasons.add(run("concepts", answer, seed).reason);
    expect(reasons.has("stable")).toBe(true);
  });

  it("ignores other skills' answers and refuses unknown or repeated items", () => {
    const other = bank.find((item) => item.skill === "debug") as AssessmentItem;
    expect(estimateAbility(bank, "concepts", [{ itemId: other.id, correct: true }]).theta).toBeCloseTo(
      estimateAbility(bank, "concepts", []).theta,
    );
    expect(() => estimateAbility(bank, "concepts", [{ itemId: "nope", correct: true }])).toThrow(/unknown/);
    const item = bank[0] as AssessmentItem;
    expect(() =>
      stopReason(bank, item.skill, [
        { itemId: item.id, correct: true },
        { itemId: item.id, correct: true },
      ]),
    ).toThrow(/twice/);
  });

  it("never serves a suspended item and prefers items not seen recently", () => {
    const p2 = bank.filter((item) => item.skill === "concepts" && item.band === "P2");
    const now = 1_000_000;
    const memory: ItemMemory = {
      suspended: new Set(p2.slice(0, 2).map((item) => item.id)),
      lastSeen: new Map(p2.slice(2, 7).map((item, index) => [item.id, now - index])),
      recentSince: now - 100,
    };
    for (let seed = 1; seed <= 20; seed += 1) {
      const first = selectNextItem(bank, "concepts", [], createSeededRng(seed), DEFAULT_ADAPTIVE_CONFIG, memory);
      expect(first?.id).toBe(p2[7]?.id);
    }
    // Every P2 item seen recently: the one seen longest ago is served, still on P2.
    const allSeen: ItemMemory = {
      suspended: new Set(),
      lastSeen: new Map(p2.map((item, index) => [item.id, now - index])),
      recentSince: now - 100,
    };
    expect(selectNextItem(bank, "concepts", [], createSeededRng(1), DEFAULT_ADAPTIVE_CONFIG, allSeen)?.id).toBe(
      p2.at(-1)?.id,
    );
    // Suspended items count as gone for the stop rule too.
    const onlySuspended: ItemMemory = {
      suspended: new Set(bank.map((i) => i.id)),
      lastSeen: new Map(),
      recentSince: 0,
    };
    expect(stopReason(bank, "concepts", [], DEFAULT_ADAPTIVE_CONFIG, onlySuspended)).toBe("bank-exhausted");
  });

  it("moves to the nearest band when the target band is used up", () => {
    const sparse: AssessmentItem[] = [
      { id: "a", skill: "debug", band: "P1" },
      { id: "b", skill: "debug", band: "P4" },
    ];
    expect(selectNextItem(sparse, "debug", [], createSeededRng(1))?.id).toBe("a");
    expect(selectNextItem(sparse, "debug", [{ itemId: "a", correct: true }], createSeededRng(1))?.id).toBe("b");
  });
});

describe("the stop rule's bounds", () => {
  const until = (config: typeof DEFAULT_ADAPTIVE_CONFIG, answer: (item: AssessmentItem) => boolean) => {
    const rng = createSeededRng(3);
    const responses: AdaptiveResponse[] = [];
    for (;;) {
      const step = nextStep(bank, "concepts", responses, rng, config);
      if (step.done) return { reason: step.reason, count: responses.length };
      responses.push({ itemId: step.item.id, correct: answer(step.item) });
    }
  };

  it("never stops before minItems, even when the target sd is already met", () => {
    const lenient = { ...DEFAULT_ADAPTIVE_CONFIG, targetSd: 5, stableWindow: 1 };
    expect(until(lenient, () => true)).toEqual({ reason: "stable", count: lenient.minItems });
  });

  it("stops at maxItems when the answers never settle", () => {
    const strict = { ...DEFAULT_ADAPTIVE_CONFIG, targetSd: 0.01 };
    let flip = false;
    expect(until(strict, () => (flip = !flip))).toEqual({ reason: "max-items", count: strict.maxItems });
  });

  it("refuses a config whose minimum is above its maximum, and an item with fewer than two options", () => {
    const broken = { ...DEFAULT_ADAPTIVE_CONFIG, minItems: 11 };
    expect(() => stopReason(bank, "concepts", [], broken)).toThrow("minItems");
    expect(() => guessOf({ id: "x", skill: "concepts", band: "P1", options: 1 })).toThrow("options");
  });
});
