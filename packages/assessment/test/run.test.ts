import { describe, expect, it } from "vitest";
import {
  type AssessmentItem,
  bandIndex,
  createSeededRng,
  PLACEMENT_SECTIONS,
  type PlacementResponse,
  placementProgress,
  placementResult,
  placementStage,
} from "../src/index.ts";
import { simulatedLearner, syntheticBank } from "./helpers.ts";

const bank = syntheticBank(6);

function take(attemptId: string, answer: (item: AssessmentItem) => boolean) {
  const responses: PlacementResponse[] = [];
  const order: string[] = [];
  for (;;) {
    const stage = placementStage(bank, attemptId, responses);
    if (stage.kind === "done") return { responses, order };
    order.push(stage.item.id);
    responses.push({ skill: stage.skill, itemId: stage.item.id, correct: answer(stage.item) });
  }
}

describe("a placement attempt", () => {
  it("goes through concepts, reading code, debugging, writing code, in that order", () => {
    const { responses } = take("attempt-1", (item) => bandIndex(item.band) <= 1);
    const sections = [...new Set(responses.map((response) => response.skill))];
    expect(sections).toEqual(PLACEMENT_SECTIONS);
    for (const skill of PLACEMENT_SECTIONS) {
      const count = responses.filter((response) => response.skill === skill).length;
      expect(count).toBeGreaterThanOrEqual(6);
      expect(count).toBeLessThanOrEqual(10);
    }
  });

  it("asks the same item again after a reload: the run is a function of its answers", () => {
    const answer = (item: AssessmentItem) => bandIndex(item.band) <= 2;
    const first = take("attempt-2", answer);
    expect(take("attempt-2", answer).order).toEqual(first.order);
    // Halfway through, the next item is the same however many times it is asked.
    const half = first.responses.slice(0, 9);
    const stage = placementStage(bank, "attempt-2", half);
    expect(stage.kind === "item" && stage.item.id).toBe(first.order[9]);
    expect(placementStage(bank, "attempt-2", half)).toEqual(stage);
  });

  it("draws differently for another attempt", () => {
    const answer = () => true;
    expect(take("attempt-a", answer).order).not.toEqual(take("attempt-b", answer).order);
  });

  it("counts what is left, shrinking as sections stop early", () => {
    const start = placementProgress(bank, "attempt-3", []);
    expect(start.answered).toBe(0);
    expect(start.total).toBe(40);
    expect(start.stage.kind === "item" && start.stage.section).toBe(1);
    const { responses } = take("attempt-3", (item) => bandIndex(item.band) === 0);
    const end = placementProgress(bank, "attempt-3", responses);
    expect(end.stage.kind).toBe("done");
    expect(end.total).toBe(responses.length);
  });

  it("scores each skill and the four together on the 10–90 scale, always as an estimate", () => {
    const rng = createSeededRng(5);
    const learner = simulatedLearner(2, rng);
    const { responses } = take("attempt-4", learner);
    const result = placementResult(bank, responses);
    for (const skill of PLACEMENT_SECTIONS) {
      expect(result.skills[skill].answered).toBeGreaterThan(0);
      expect(result.skills[skill].score).toBeGreaterThanOrEqual(10);
    }
    const mean = PLACEMENT_SECTIONS.reduce((sum, skill) => sum + result.skills[skill].score, 0) / 4;
    expect(result.overall.score).toBe(Math.round(mean));
    expect(Math.abs(bandIndex(result.overall.band) - 2)).toBeLessThanOrEqual(1);
  });

  it("names the weakest and strongest skill", () => {
    const { responses } = take("attempt-5", (item) => item.skill !== "debug");
    const result = placementResult(bank, responses);
    expect(result.weakest).toBe("debug");
    expect(result.strongest).not.toBe("debug");
  });

  it("leaves out suspended items' answers", () => {
    const { responses } = take("attempt-6", () => true);
    const suspended = new Set(responses.filter((r) => r.skill === "concepts").map((r) => r.itemId));
    const result = placementResult(bank, responses, {
      memory: { suspended, lastSeen: new Map(), recentSince: 0 },
    });
    expect(result.skills.concepts.answered).toBe(0);
  });
});

describe("edge cases of an attempt", () => {
  it("with no answer: the lowest band, no weakest or strongest skill, not complete", () => {
    const result = placementResult(bank, []);
    expect(result).toMatchObject({
      overall: { score: 10, band: "P1" },
      weakest: null,
      strongest: null,
      complete: false,
    });
  });

  it("an abandoned attempt is scored on the skills it measured only", () => {
    const { responses } = take("attempt-partial", () => true);
    const concepts = responses.filter((response) => response.skill === "concepts");
    const result = placementResult(bank, concepts);
    expect(result.overall.score).toBe(result.skills.concepts.score);
    expect(result.weakest).toBe("concepts");
    expect(result.complete).toBe(false);
  });

  it("an item suspended after the attempt is not scored, and its section never opens again", () => {
    const { responses } = take("attempt-suspend", (item) => bandIndex(item.band) <= 1);
    const first = responses[0];
    if (!first) throw new Error("no answer");
    const memory = { suspended: new Set([first.itemId]), lastSeen: new Map(), recentSince: 0 };
    expect(placementStage(bank, "attempt-suspend", responses, { memory }).kind).toBe("done");
    const progress = placementProgress(bank, "attempt-suspend", responses, { memory });
    expect(progress.answered).toBeLessThanOrEqual(progress.total);
    expect(placementResult(bank, responses, { memory }).skills.concepts.answered).toBe(
      responses.filter((response) => response.skill === "concepts").length - 1,
    );
  });

  it("an item retired from the bank since is left out, never an error", () => {
    const { responses } = take("attempt-retired", () => false);
    const retired = responses[0]?.itemId;
    const smaller = bank.filter((item) => item.id !== retired);
    expect(() => placementResult(smaller, responses)).not.toThrow();
    expect(placementResult(smaller, responses).skills.concepts.answered).toBe(
      responses.filter((response) => response.skill === "concepts").length - 1,
    );
  });

  it("a thin bank: the section takes what it has and stops", () => {
    const thin = bank.filter((item) => item.skill !== "debug" || bandIndex(item.band) === 0).slice();
    const debugItems = thin.filter((item) => item.skill === "debug").length;
    const responses: PlacementResponse[] = [];
    for (;;) {
      const stage = placementStage(thin, "attempt-thin", responses);
      if (stage.kind === "done") break;
      responses.push({ skill: stage.skill, itemId: stage.item.id, correct: true });
    }
    expect(responses.filter((response) => response.skill === "debug")).toHaveLength(Math.min(debugItems, 10));
  });
});
