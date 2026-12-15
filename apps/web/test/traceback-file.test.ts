import { describe, expect, it } from "vitest";
import { parseTraceback, renameTracebackFile } from "../components/ui/traceback-parse";

const raw =
  "Traceback (most recent call last):\n  File \"main.py\", line 2, in <module>\n    print(x)\nNameError: name 'x' is not defined\n";

describe("renameTracebackFile", () => {
  it("shows the editor's file name in place of main.py", () => {
    const shown = renameTracebackFile(raw, "main.py", "esercizio.py");
    expect(shown).toContain('File "esercizio.py", line 2');
    expect(shown).not.toContain("main.py");
  });

  it("still reads as the learner's own frame", () => {
    const parsed = parseTraceback(renameTracebackFile(raw, "main.py", "esercizio.py"));
    expect(parsed.frames).toMatchObject([{ file: "esercizio.py", line: 2, own: true }]);
  });
});
