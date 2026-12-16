import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { docLinksFor } from "@pylab/curriculum";
import { type Db, lessonProgressRepository, schema } from "@pylab/db";
import { lessonPages } from "@pylab/paths";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  advanceLesson,
  DailyLimitError,
  explainError,
  fallbackHint,
  getLessonView,
  giveHint,
  guardFreeAnswerWith,
  memoryAnalytics,
  PracticeError,
  revealSolution,
  revealsSolution,
  setAnalyticsAdapter,
  type TutorModel,
} from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const anna = { userId: "user-a" };
const quiet = { error: () => {}, warn: () => {} };
const lesson = "p1-m1-l1";
const itemId = "ex-p1-01";

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

function fakeModel(
  answer: string | (() => never),
): TutorModel & { calls: { purpose: string; system: string; prompt: string }[] } {
  const calls: { purpose: string; system: string; prompt: string }[] = [];
  const model = (async (input) => {
    calls.push(input);
    return typeof answer === "string" ? answer : answer();
  }) as TutorModel & { calls: typeof calls };
  model.calls = calls;
  return model;
}

let events: ReturnType<typeof memoryAnalytics>;
beforeEach(() => {
  events = memoryAnalytics();
  setAnalyticsAdapter(events);
});
afterEach(() => setAnalyticsAdapter(undefined));

describe("graded hints", () => {
  it("one level at a time up to three, each counted and tracked", async () => {
    const db = await database();
    const model = fakeModel("Which function shows a value on screen?");
    const levels = [];
    for (let i = 0; i < 4; i++) {
      levels.push(
        (await giveHint(anna, { lessonId: lesson, itemId, code: "", lang: "it" }, { db, model, log: quiet })).level,
      );
    }
    expect(levels).toEqual([1, 2, 3, 3]);
    // Hints 1 and 2 at low effort; the third, when the learner is still stuck, escalates (#55).
    expect(model.calls.map((call) => call.purpose)).toEqual(["hint", "hint", "hint_escalated", "hint_escalated"]);
    // The spend ledger is told who asked, so it can count people (it keeps an irreversible reference, not the id).
    expect(model.calls.every((call) => (call as { userId?: string }).userId === anna.userId)).toBe(true);
    expect(model.calls[0]?.system).toContain("hint 1 of 3");
    expect(model.calls[2]?.system).toContain("hint 3 of 3");
    expect(model.calls[0]?.system).toContain("Italian");
    expect(events.events.map((e) => e.properties)).toEqual([
      { itemId, level: 1 },
      { itemId, level: 2 },
      { itemId, level: 3 },
      { itemId, level: 3 },
    ]);
    expect((await getLessonView(anna, lesson, { db })).progress.hints).toEqual({ [itemId]: 3 });
  });

  it("from the second hint offers the lesson's official docs, and passes on no other link", async () => {
    const db = await database();
    const step = fake.getLesson(lesson);
    const docs = docLinksFor(step && "introduces" in step ? step.introduces : [], "it");
    const cited = docs[0];
    if (!cited) throw new Error("the lesson has no docs links");
    const model = fakeModel(`Rileggi ${cited.url} e https://example.com/print.`);
    const ask = () => giveHint(anna, { lessonId: lesson, itemId, code: "", lang: "it" }, { db, model, log: quiet });
    await ask();
    const second = await ask();
    expect(model.calls[0]?.prompt).not.toContain("docs.python.org");
    expect(model.calls[1]?.prompt).toContain(cited.url);
    expect(second.text).toBe(`Rileggi ${cited.url} e .`);
  });

  it("never passes on a hint that gives the solution away", async () => {
    const db = await database();
    const item = fake.getItem(itemId);
    if (!item || !("solution" in item)) throw new Error("no item");
    const leaky = fakeModel(`Just write ${item.solution.split("\n")[1]}`);
    const hint = await giveHint(
      anna,
      { lessonId: lesson, itemId, code: "", lang: "en" },
      { db, model: leaky, log: quiet },
    );
    expect(hint.source).toBe("fallback");
    expect(revealsSolution(fake, hint.text, item.solution)).toBe(false);
  });

  it("falls back to the curriculum when no model answers", async () => {
    const db = await database();
    const broken = fakeModel(() => {
      throw new Error("no key");
    });
    const hint = await giveHint(
      anna,
      { lessonId: lesson, itemId, code: "", lang: "it" },
      { db, model: broken, log: quiet },
    );
    expect(hint).toMatchObject({ level: 1, source: "fallback" });
    expect(hint.text).toContain("Pensa");
  });

  it("stops at the daily cap before any model call", async () => {
    const db = await database();
    const model = fakeModel("A question.");
    const env = { AI_DAILY_LIMIT_TUTOR_MESSAGE: "1" };
    await giveHint(anna, { lessonId: lesson, itemId, code: "", lang: "en" }, { db, model, env, log: quiet });
    await expect(
      giveHint(anna, { lessonId: lesson, itemId, code: "", lang: "en" }, { db, model, env, log: quiet }),
    ).rejects.toBeInstanceOf(DailyLimitError);
    expect(model.calls).toHaveLength(1);
  });

  it("only for code items of the lesson", async () => {
    const db = await database();
    const model = fakeModel("x");
    await expect(
      giveHint(anna, { lessonId: lesson, itemId: "mc-p1-01", code: "", lang: "en" }, { db, model }),
    ).rejects.toBeInstanceOf(PracticeError);
    await expect(
      giveHint(anna, { lessonId: lesson, itemId: "ex-p1-05", code: "", lang: "en" }, { db, model }),
    ).rejects.toBeInstanceOf(PracticeError);
    await expect(
      giveHint(anna, { lessonId: "nope", itemId, code: "", lang: "en" }, { db, model }),
    ).rejects.toBeInstanceOf(PracticeError);
  });

  it("fallback hints: the objective, the lesson's rule, then the planted mistake", () => {
    const bug = fake.getItem("bug-p1-01");
    const exercise = fake.getItem(itemId);
    if (!bug || !exercise) throw new Error("no item");
    const remember = { en: "print shows values.", it: "print mostra i valori." };
    expect(fallbackHint(fake, exercise, 1, remember).en).toContain("fake P1.BAS.1");
    expect(fallbackHint(fake, exercise, 2, remember).it).toBe("Ricorda: print mostra i valori.");
    expect(fallbackHint(fake, bug, 3, remember).en).toContain("same quote");
    expect(fallbackHint(fake, exercise, 3, null).en).toContain("line by line");
  });
});

describe("the solution", () => {
  it("only after the third hint, and then the item never counts as solved", async () => {
    const db = await database();
    const model = fakeModel("Look at the quotes.");
    await expect(revealSolution(anna, { lessonId: lesson, itemId }, { db })).rejects.toMatchObject({
      code: "not_reachable",
    });
    for (let i = 0; i < 3; i++)
      await giveHint(anna, { lessonId: lesson, itemId, code: "", lang: "en" }, { db, model, log: quiet });
    const { solution } = await revealSolution(anna, { lessonId: lesson, itemId }, { db });
    expect(solution).toContain("print");
    expect((await lessonProgressRepository.get(db, anna.userId, lesson))?.solutionShown).toEqual([itemId]);
    // The page can move on past an item whose solution was shown.
    await advanceLesson(anna, lesson, 1, { db });
    await advanceLesson(anna, lesson, 2, { db }).catch(() => null);
  });
});

describe("errors in plain words", () => {
  it("the common ones from the static map, without a model or the cap", async () => {
    const db = await database();
    const model = fakeModel("never called");
    const out = await explainError(
      anna,
      {
        code: "print(x)",
        error: { type: "NameError", message: "name 'x' is not defined", line: 1, traceback: "" },
        lang: "it",
      },
      { db, model, env: { AI_DAILY_LIMIT_TUTOR_MESSAGE: "0" }, log: quiet },
    );
    expect(out.source).toBe("static");
    expect(out.text).toContain("x");
    expect(model.calls).toHaveLength(0);
  });

  it("the rest from traceback_explain, within the cap; a generic sentence when the model fails", async () => {
    const db = await database();
    const model = fakeModel("You called a number as if it were a function.");
    const error = { type: "TypeError", message: "'int' object is not callable", line: 2, traceback: "Traceback…" };
    const out = await explainError(anna, { code: "x = 1\nx()", error, lang: "en" }, { db, model, log: quiet });
    expect(out).toEqual({ text: "You called a number as if it were a function.", source: "model" });
    expect(model.calls[0]?.purpose).toBe("traceback_explain");
    const broken = fakeModel(() => {
      throw new Error("down");
    });
    expect((await explainError(anna, { code: "", error, lang: "it" }, { db, model: broken, log: quiet })).source).toBe(
      "fallback",
    );
    await expect(
      explainError(
        anna,
        { code: "", error, lang: "it" },
        { db, model, env: { AI_DAILY_LIMIT_TUTOR_MESSAGE: "0" }, log: quiet },
      ),
    ).rejects.toBeInstanceOf(DailyLimitError);
  });

  it("escalates after two hints on the same exercise, not before (#55)", async () => {
    const db = await database();
    const model = fakeModel("You called a number as if it were a function.");
    const error = { type: "TypeError", message: "'int' object is not callable", line: 2, traceback: "Traceback…" };
    const ask = () =>
      explainError(anna, { code: "x()", error, lang: "en", lessonId: lesson, itemId }, { db, model, log: quiet });
    const hint = () => giveHint(anna, { lessonId: lesson, itemId, code: "", lang: "en" }, { db, model, log: quiet });
    await ask();
    await hint();
    await ask();
    await hint();
    await ask();
    const explains = model.calls.filter((call) => call.purpose.startsWith("traceback"));
    expect(explains.map((call) => call.purpose)).toEqual([
      "traceback_explain",
      "traceback_explain",
      "traceback_explain_escalated",
    ]);
  });
});

describe("free answers in the chat (#52)", () => {
  const context = (item: string, lang = "Italian") =>
    `The learner is in lesson ${lesson} of PyLab, with the tutor panel open. Answer in ${lang}.\nThey are on item ${item} (write_program): "..."`;
  const solution = () => {
    const item = fake.getItem(itemId);
    if (!item || !("solution" in item)) throw new Error("no code item");
    return { item, code: item.solution };
  };

  it("lets an answer that points the way through", () => {
    expect(guardFreeAnswerWith(fake, "Usa print due volte, una per riga.", context(itemId))).toBeNull();
  });

  it("keeps the official docs links of the registry and takes out any other", () => {
    const [doc] = docLinksFor(["for"], "it");
    if (!doc) throw new Error("no docs link");
    expect(guardFreeAnswerWith(fake, `Guarda ${doc.url}`, context(itemId))).toBeNull();
    expect(guardFreeAnswerWith(fake, `Guarda [qui](https://example.com) e ${doc.url}`, context(itemId))).toBe(
      `Guarda qui e ${doc.url}`,
    );
  });

  it("replaces an answer with the solution by the open item's first hint, in the panel's language", () => {
    const { item, code } = solution();
    const answer = `Ecco qui:\n\n\`\`\`python\n${code}\n\`\`\``;
    expect(guardFreeAnswerWith(fake, answer, context(itemId))).toBe(fallbackHint(fake, item, 1, null).it);
    expect(guardFreeAnswerWith(fake, answer, context(itemId, "English"))).toBe(fallbackHint(fake, item, 1, null).en);
  });

  it("never refuses what the lessons already show: quoting a concept or its example is fine", () => {
    const shown = (value: unknown): string =>
      typeof value === "string"
        ? value
        : value && typeof value === "object"
          ? Object.values(value).map(shown).join("\n")
          : "";
    expect(fake.pathSteps().filter((step) => guardFreeAnswerWith(fake, shown(step), context(itemId)))).toEqual([]);
  });

  it("compares whole lines, any quote style, and never counts the learner's own code", () => {
    const { item, code } = solution();
    expect(guardFreeAnswerWith(fake, code.replace(/"/g, "'"), context(itemId))).toBe(
      fallbackHint(fake, item, 1, null).it,
    );
    const [first = ""] = code.split("\n");
    expect(guardFreeAnswerWith(fake, `Prova con \`${first}\` all'inizio.`, context(itemId))).not.toBeNull();
    expect(guardFreeAnswerWith(fake, code, `${context(itemId)}\nTheir code so far:\n${code}`)).toBeNull();
  });

  it("finds the open item's lines anywhere: in a sentence, after a prompt sign, with a comment, in a longer line", () => {
    const { code } = solution();
    for (const line of code.split("\n").filter((entry) => entry.trim().length >= 8)) {
      const secret = guardFreeAnswerWith(fake, line, context(itemId)) !== null;
      if (!secret) continue;
      for (const answer of [
        `Scrivi ${line.trim()} e funziona.`,
        `>>> ${line.trim()}`,
        `${line.trim()}  # fatto`,
        `Prova: ${line.trim()}; poi esegui.`,
      ]) {
        expect(guardFreeAnswerWith(fake, answer, context(itemId)), answer).not.toBeNull();
      }
    }
  });

  it("refuses every answer the leak measure counts, for every code item, however the line is written", () => {
    const lessonOf = (id: string) =>
      [...fake.pathSteps(), ...fake.aiModules.flatMap((m) => [...m.lessons, ...(m.project ? [m.project] : [])])].find(
        (step) => lessonPages(step).some((page) => page.kind === "item" && page.itemId === id),
      )?.id;
    const missed: string[] = [];
    for (const item of fake.items) {
      if (!("solution" in item)) continue;
      const home = lessonOf(item.id) ?? lesson;
      const inLesson = (open: string) =>
        `The learner is in lesson ${home} of PyLab, with the tutor panel open. Answer in Italian.\nThey are on item ${open} (code_exercise): "..."`;
      // The right item, another one (the browser can say anything) and none at all.
      const prompts = [inLesson(item.id), inLesson("ex-p1-01"), `The learner is in lesson ${home} of PyLab.`];
      for (const line of item.solution.split("\n").map((entry) => entry.trim())) {
        for (const answer of [line, `Scrivi ${line} e funziona.`, `${line}  # ok`, `>>> ${line}`, `\`${line}\``]) {
          if (!revealsSolution(fake, answer, item.solution, { exceptShown: true })) continue;
          for (const prompt of prompts) {
            if (guardFreeAnswerWith(fake, answer, prompt) === null) missed.push(`${item.id}: ${answer}`);
          }
        }
      }
    }
    expect(missed).toEqual([]);
  });

  it("refuses an exam or placement solution in any lesson, but not the idioms it shares with the lessons", () => {
    const anywhere = `The learner is in lesson ${lesson} of PyLab, with the tutor panel open. Answer in Italian.`;
    const missed: string[] = [];
    let checked = 0;
    for (const item of [...fake.examItems, ...fake.placementItems]) {
      if (!("solution" in item)) continue;
      // An item that differs from what the learner reads by one line (a fix-the-bug item's fix) is left out: that line
      // alone is usually an idiom (`except ValueError:`) the tutor must stay free to write.
      const page = new Set(
        [item.kind === "fix_bug" ? item.code : "", "starter" in item ? item.starter : ""]
          .join("\n")
          .split("\n")
          .map((line) => line.trim()),
      );
      const own = item.solution
        .split("\n")
        .filter((line) => !page.has(line.trim()) && revealsSolution(fake, line, item.solution, { exceptShown: true }));
      if (own.length < 2) continue;
      checked += 1;
      for (const answer of [
        `\`\`\`python\n${item.solution}\n\`\`\``,
        `Ecco: ${item.solution.split("\n").join(" ; ")}`,
      ]) {
        if (guardFreeAnswerWith(fake, answer, anywhere) === null) missed.push(item.id);
      }
    }
    expect(missed).toEqual([]);
    expect(checked).toBeGreaterThanOrEqual(25);
    for (const answer of [
      "Per contare: `count = 0` e poi `count += 1`.",
      "Scrivi `except ValueError:` sotto il try.",
      "Il costruttore: `def __init__(self):`",
      "Alla fine `return self`.",
      "Usa `for ch in word:` per scorrere le lettere.",
    ]) {
      expect(guardFreeAnswerWith(fake, answer, anywhere), answer).toBeNull();
    }
  });

  it("does not take a longer name or number for a solution line", () => {
    const leaks = (text: string, solution: string) => revealsSolution(fake, text, solution);
    expect(leaks("max_steps = 0", "steps = 0")).toBe(false);
    expect(leaks("retries += 1", "tries += 1")).toBe(false);
    expect(leaks("elif n % 2 == 0:", "if n % 2 == 0:")).toBe(false);
    expect(leaks("price = 0.5", "price = 0")).toBe(false);
    expect(leaks("page = 300", "age = 30")).toBe(false);
    expect(leaks("Scrivi steps = 0 prima del ciclo.", "steps = 0")).toBe(true);
    expect(leaks("if n%2==0 : print('odd')", "if n % 2 == 0:")).toBe(true);
  });

  it("measures a leak as the guard does: lines the learner already reads are not one", () => {
    const { code } = solution();
    const [first = ""] = code.split("\n");
    expect(revealsSolution(fake, `Scrivi ${first} e basta.`, code)).toBe(true);
    expect(revealsSolution(fake, `Scrivi ${first} e basta.`, code, { given: `Their code so far:\n${first}` })).toBe(
      false,
    );
  });

  it("lets generic lines of other exercises through: a loop example is not a solution", () => {
    for (const line of ["x = int(input())", "i = i + 1", "print(i)", "if x > 0:"]) {
      expect(guardFreeAnswerWith(fake, `\`\`\`python\n${line}\n\`\`\``, context(itemId))).toBeNull();
    }
    expect(guardFreeAnswerWith(fake, "price = 0.5\nage = 300", context(itemId))).toBeNull();
  });

  it("checks every exercise's solution, whatever item the browser says is open", () => {
    const { code } = solution();
    expect(guardFreeAnswerWith(fake, code, context("bug-p1-01"))).not.toBeNull();
    // A long line of another item, inside a sentence, gives that item away too.
    const long = fake.getItem("ex-p1-04");
    if (!long || !("solution" in long)) throw new Error("no ex-p1-04");
    const line = long.solution.split("\n").find((entry) => entry.includes("number_that_gets_shown")) ?? "";
    expect(guardFreeAnswerWith(fake, `Usa ${line.trim()} alla fine.`, context(itemId))).not.toBeNull();
    expect(guardFreeAnswerWith(fake, code, "no context at all")).toMatch(/can't write the solution/);
  });
});
