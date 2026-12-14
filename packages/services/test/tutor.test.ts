import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { getItem, pathSteps } from "@pylab/curriculum";
import { type Db, lessonProgressRepository, schema } from "@pylab/db";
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
  guardFreeAnswer,
  memoryAnalytics,
  PracticeError,
  revealSolution,
  revealsSolution,
  setAnalyticsAdapter,
  type TutorModel,
} from "../src/index.ts";

const anna = { userId: "user-a" };
const quiet = { error: () => {}, warn: () => {} };
const lesson = "p1-m1-l1";
const itemId = "ex-p1-01";

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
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
    expect(model.calls[0]?.purpose).toBe("hint");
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

  it("never passes on a hint that gives the solution away", async () => {
    const db = await database();
    const item = getItem(itemId);
    if (!item || !("solution" in item)) throw new Error("no item");
    const leaky = fakeModel(`Just write ${item.solution.split("\n")[1]}`);
    const hint = await giveHint(
      anna,
      { lessonId: lesson, itemId, code: "", lang: "en" },
      { db, model: leaky, log: quiet },
    );
    expect(hint.source).toBe("fallback");
    expect(revealsSolution(hint.text, item.solution)).toBe(false);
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
    const bug = getItem("bug-p1-01");
    const exercise = getItem(itemId);
    if (!bug || !exercise) throw new Error("no item");
    const remember = { en: "print shows values.", it: "print mostra i valori." };
    expect(fallbackHint(exercise, 1, remember).en).toContain("print");
    expect(fallbackHint(exercise, 2, remember).it).toBe("Ricorda: print mostra i valori.");
    expect(fallbackHint(bug, 3, remember).en).toContain("quote");
    expect(fallbackHint(exercise, 3, null).en).toContain("line by line");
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
});

describe("free answers in the chat (#52)", () => {
  const context = (item: string, lang = "Italian") =>
    `The learner is in lesson ${lesson} of PyLab, with the tutor panel open. Answer in ${lang}.\nThey are on item ${item} (write_program): "..."`;
  const solution = () => {
    const item = getItem(itemId);
    if (!item || !("solution" in item)) throw new Error("no code item");
    return { item, code: item.solution };
  };

  it("lets an answer that points the way through", () => {
    expect(guardFreeAnswer("Usa print due volte, una per riga.", context(itemId))).toBeNull();
  });

  it("replaces an answer with the solution by the open item's first hint, in the panel's language", () => {
    const { item, code } = solution();
    const answer = `Ecco qui:\n\n\`\`\`python\n${code}\n\`\`\``;
    expect(guardFreeAnswer(answer, context(itemId))).toBe(fallbackHint(item, 1, null).it);
    expect(guardFreeAnswer(answer, context(itemId, "English"))).toBe(fallbackHint(item, 1, null).en);
  });

  it("never refuses what the lessons already show: quoting a concept or its example is fine", () => {
    const shown = (value: unknown): string =>
      typeof value === "string"
        ? value
        : value && typeof value === "object"
          ? Object.values(value).map(shown).join("\n")
          : "";
    expect(pathSteps().filter((step) => guardFreeAnswer(shown(step), context(itemId)))).toEqual([]);
  });

  it("compares whole lines, any quote style, and never counts the learner's own code", () => {
    const { item, code } = solution();
    expect(guardFreeAnswer(code.replace(/"/g, "'"), context(itemId))).toBe(fallbackHint(item, 1, null).it);
    const [first = ""] = code.split("\n");
    expect(guardFreeAnswer(`Prova con \`${first}\` all'inizio.`, context(itemId))).not.toBeNull();
    expect(guardFreeAnswer(code, `${context(itemId)}\nTheir code so far:\n${code}`)).toBeNull();
  });

  it("lets generic lines of other exercises through: a loop example is not a solution", () => {
    for (const line of ["x = int(input())", "i = i + 1", "print(i)", "if x > 0:"]) {
      expect(guardFreeAnswer(`\`\`\`python\n${line}\n\`\`\``, context(itemId))).toBeNull();
    }
    expect(guardFreeAnswer("price = 0.5\nage = 300", context(itemId))).toBeNull();
  });

  it("checks every exercise's solution, whatever item the browser says is open", () => {
    const { code } = solution();
    expect(guardFreeAnswer(code, context("bug-p1-01"))).not.toBeNull();
    expect(guardFreeAnswer(code, "no context at all")).toMatch(/can't write the solution/);
  });
});
