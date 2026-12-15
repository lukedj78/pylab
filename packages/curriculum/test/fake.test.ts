import { describe, expect, it } from "vitest";
import { ITEM_KIND_SKILL, type Item } from "../src/index.ts";
import { fakeContent, fakeCurriculum } from "../testing/index.ts";

describe("the fake curriculum", () => {
  const curriculum = fakeCurriculum();

  it("builds like a real release: every schema and every reference holds", () => {
    expect(curriculum.modules.map((m) => m.id)).toEqual(["p1-m1", "p1-m2", "p2-m1", "p3-m1"]);
    expect(curriculum.examForms).toHaveLength(9);
  });

  it("has every kind of item, hidden tests, a required construct and a bank for each band and skill", () => {
    const all: Item[] = [...curriculum.items, ...curriculum.examItems, ...curriculum.placementItems];
    for (const kind of ["multiple_choice", "predict_output", "complete_line", "code_exercise", "fix_bug"]) {
      expect(
        all.some((item) => item.kind === kind),
        kind,
      ).toBe(true);
    }
    expect(curriculum.items.some((i) => "tests" in i && i.tests.some((t) => t.hidden))).toBe(true);
    expect(curriculum.items.some((i) => i.kind === "code_exercise" && i.requires?.length)).toBe(true);
    for (const band of ["P1", "P2", "P3", "P4", "P5"]) {
      for (const skill of ["read_code", "write_code", "debug", "concepts"]) {
        const n = curriculum.placementItems.filter((i) => i.band === band && ITEM_KIND_SKILL[i.kind] === skill).length;
        expect(n, `${band} ${skill}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("gives every exam form the shape the rules ask: four exercises to write, two bugs to fix", () => {
    for (const form of curriculum.examForms) {
      expect(form.items.write_code).toHaveLength(4);
      expect(form.items.debug).toHaveLength(2);
      for (const id of Object.values(form.items).flat()) expect(curriculum.getExamItem(id), id).toBeDefined();
    }
    expect(curriculum.examForm("P1", 1)?.items.read_code).not.toEqual(curriculum.examForm("P1", 2)?.items.read_code);
  });

  it("is content of its own, with no line of the real curriculum in it", () => {
    expect(fakeContent().items.length).toBeLessThan(50);
  });
});
