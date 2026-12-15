import { describe, expect, it } from "vitest";
import { AI_ERRORS, COMMON_ERRORS, explainCommonError, verdictOf } from "../src/index.ts";

describe("the static map of common errors", () => {
  it("has eleven entries, each with both languages", () => {
    expect(COMMON_ERRORS).toHaveLength(11);
    for (const entry of COMMON_ERRORS) {
      expect(entry.explanation.en.length).toBeGreaterThan(20);
      expect(entry.explanation.it.length).toBeGreaterThan(20);
    }
  });

  it("explains the simulated model's errors in both languages (#231)", () => {
    expect(AI_ERRORS.map((entry) => entry.type)).toEqual(["NoRecordedResponse", "SchemaMismatchError"]);
    for (const entry of AI_ERRORS) {
      expect(entry.explanation.en.length).toBeGreaterThan(20);
      expect(entry.explanation.it.length).toBeGreaterThan(20);
    }
  });

  it.each([
    [{ type: "SyntaxError", message: "expected ':'" }, "missing_colon"],
    [{ type: "SyntaxError", message: "unterminated string literal (detected at line 1)" }, "unclosed_string"],
    [{ type: "SyntaxError", message: "'(' was never closed" }, "unclosed_bracket"],
    [{ type: "SyntaxError", message: "invalid syntax" }, "syntax"],
    [{ type: "IndentationError", message: "expected an indented block after 'if' statement on line 1" }, "indentation"],
    [{ type: "NameError", message: "name 'totale' is not defined" }, "name_typo"],
    [{ type: "TypeError", message: 'can only concatenate str (not "int") to str' }, "str_int_concat"],
    [{ type: "TypeError", message: "unsupported operand type(s) for +: 'int' and 'str'" }, "str_int_concat"],
    [{ type: "ValueError", message: "invalid literal for int() with base 10: '3.5'" }, "wrong_conversion"],
    [{ type: "ZeroDivisionError", message: "division by zero" }, "zero_division"],
    [{ type: "IndexError", message: "list index out of range" }, "index_out_of_range"],
    [{ type: "EOFError", message: "EOF when reading a line" }, "input_without_data"],
    [{ type: "NoRecordedResponse", message: "the simulated model has no recorded answer" }, "ai_no_recorded_response"],
    [{ type: "SchemaMismatchError", message: "answer['label'] is 'ok'" }, "ai_schema_mismatch"],
  ])("explains %o without a model", (error, code) => {
    expect(explainCommonError(error)?.code).toBe(code);
  });

  it("fills in the unknown name", () => {
    expect(
      explainCommonError({ type: "NameError", message: "name 'Totale' is not defined" })?.explanation.it,
    ).toContain("Totale");
  });

  it("leaves the rest to the tutor", () => {
    expect(explainCommonError({ type: "TypeError", message: "'int' object is not callable" })).toBeNull();
    expect(explainCommonError({ type: "KeyError", message: "'a'" })).toBeNull();
    expect(explainCommonError({ type: "ValueError", message: "math domain error" })).toBeNull();
  });
});

describe("the verdict", () => {
  it("right only when every test passed", () => {
    expect(verdictOf({ passedCount: 4, total: 4, error: false })).toBe("passed");
    expect(verdictOf({ passedCount: 2, total: 4, error: false })).toBe("almost");
    expect(verdictOf({ passedCount: 0, total: 4, error: false })).toBe("not_yet");
    expect(verdictOf({ passedCount: 0, total: 0, error: false })).toBe("not_yet");
    expect(verdictOf({ passedCount: 4, total: 4, error: true })).toBe("error");
  });

  it("not right while a required construct is missing, and failing tests come first", () => {
    expect(verdictOf({ passedCount: 4, total: 4, error: false, missing: 1 })).toBe("missing");
    expect(verdictOf({ passedCount: 4, total: 4, error: false, missing: 0 })).toBe("passed");
    expect(verdictOf({ passedCount: 2, total: 4, error: false, missing: 1 })).toBe("almost");
    expect(verdictOf({ passedCount: 4, total: 4, error: true, missing: 1 })).toBe("error");
  });
});
