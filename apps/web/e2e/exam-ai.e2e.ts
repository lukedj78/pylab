import type { Page } from "@playwright/test";
import { AI_EXAM_FIXTURE_FORMS, AI_EXAM_FIXTURE_PROJECT } from "@pylab/curriculum";
import { EXAM_RULES_VERSION } from "@pylab/exam";
import { aiModuleSteps } from "@pylab/paths";
import { expect, test } from "./coverage";
import { fake } from "./curriculum.ts";
import { asLearner, axe, handIn, own, sql, userIdOf } from "./exam-steps";
import { freshEmail, type Lang, say, signUpWithInvite, typeCode } from "./invitee";

/**
 * The AI track's exam (#20, boards E1–E4 in their AI variant) on the stand-in AI exam the e2e server serves
 * (EXAM_FIXTURES_E2E=1): its final project calls the model through PyLab's endpoint, and the model is the mock provider
 * (evals/mock-openai.mjs), which answers every call with the same text, bills its usage, and is down for a message
 * that asks it to be. Three ways through the project: passed, the cap reached, the service down.
 */
const lang: Lang = "en";
const form = AI_EXAM_FIXTURE_FORMS[0];
if (!form) throw new Error("no stand-in AI form");

/** A learner with the AI branch open (P3 exam passed) and the AI modules in `modules` finished. */
async function aiLearner(page: Page, who: string, modules: readonly string[] = ["a1", "a2", "a3", "a4"]) {
  const email = freshEmail(who);
  await signUpWithInvite(page, lang, email);
  await page.getByRole("button", { name: say(lang, "Today.startP1") }).click();
  await expect(page.getByTestId("continue-lesson")).toBeVisible();
  const userId = await userIdOf(email);
  await asLearner(userId, async (client) => {
    await client.query(
      `update user_profiles set current_path = 'P3_P4', earned_band = 'P4', overall_band = 'P4' where user_id = $1`,
      [userId],
    );
    await finishAi(client, userId, modules);
  });
  return userId;
}

async function finishAi(
  client: { query: (q: string, v: unknown[]) => Promise<unknown> },
  userId: string,
  modules: readonly string[],
) {
  for (const module of fake.aiModules.filter((m) => modules.includes(m.id))) {
    for (const step of aiModuleSteps(module)) {
      await client.query(
        `insert into lesson_progress (user_id, lesson_id, step, completed_at) values ($1, $2, 1, now())
         on conflict (user_id, lesson_id) do update set completed_at = now()`,
        [userId, step.id],
      );
    }
  }
}

/** The attempt E1 starts, with parts 1 and 3 carried, so the run asks the three exercises and the project. */
async function startAttempt(userId: string) {
  await asLearner(userId, (client) =>
    client.query(
      `insert into exam_attempts (user_id, band, track, version, rules_version, carried)
       values ($1, 'P3', 'ai', 1, $2, $3::jsonb)`,
      [userId, EXAM_RULES_VERSION, JSON.stringify(["read_code", "concepts", "debug"])],
    ),
  );
}

/** A program that says it is asking, then asks the model once with `prefix` before the question. */
const ASK_ONCE = (prefix: string) =>
  `import pylab_ai\n\nquestion = input()\nprint("asking")\npylab_ai.complete([{"role": "user", "content": "${prefix} " + question}])\n`;

/** Hands in the three exercises right and stops at the project, its brief and its spend on screen. */
async function toProject(page: Page, cap = "€1.00") {
  await page.goto("/en/app/ai/exam/run");
  for (const id of form?.items.write_code ?? []) await handIn(page, lang, id);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(AI_EXAM_FIXTURE_PROJECT.title.en);
  await expect(page.getByTestId("exam-ai-budget")).toContainText(`€0.00 of ${cap}`);
}

test("the AI exam opens after A4, from Percorso and Today, with its spend cap", async ({ page }) => {
  test.setTimeout(120_000);
  const userId = await aiLearner(page, "exam-ai-open", ["a1", "a2", "a3"]);
  await page.goto("/en/app/ai/exam");
  await expect(page.getByTestId("exam-not-ready")).toHaveText(say(lang, "ExamAi.notReady"));
  await expect(page.getByTestId("exam-start")).toHaveCount(0);

  await asLearner(userId, (client) => finishAi(client, userId, ["a4"]));
  await page.goto("/en/app");
  await expect(page.getByTestId("today-ai")).toHaveAttribute("data-next", "exam");
  await page.goto("/en/app/path");
  const exam = page.getByTestId("track-map-wide").getByTestId("track-exam");
  await expect(exam).toHaveAttribute("data-open", "true");
  await exam.click();
  await page.waitForURL(/\/en\/app\/ai\/exam$/);
  await expect(page.getByTestId("exam-intro-part")).toHaveCount(4);
  await expect(page.getByTestId("exam-intro-ai-cap")).toContainText("€1.00");
  await expect(page.getByTestId("exam-intro-ai-cap")).toContainText("€0.60");
  await expect(page.getByTestId("exam-start")).toBeVisible();
  await axe(page);
  // The Python exam's page is the one of the learner's own path, untouched by the AI exam.
  await page.goto("/en/app/exam");
  await expect(page.getByTestId("exam-intro-ai-cap")).toHaveCount(0);
});

test("a final project that calls the model and passes its tests completes the AI branch, the band stays", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const userId = await aiLearner(page, "exam-ai-pass");
  await startAttempt(userId);
  await toProject(page);

  // Run: on the server, on the example, with the real (here mock) model; the spend shows.
  await typeCode(page, lang, AI_EXAM_FIXTURE_PROJECT.solution);
  await page.getByTestId("exam-run").click();
  await expect(page.getByTestId("exam-output")).toContainText("answered: yes", { timeout: 60_000 });
  await expect(page.getByTestId("exam-ai-budget")).not.toContainText("€0.00 of");
  await axe(page);

  await page.getByTestId("exam-submit").click();
  await page.waitForURL(/\/en\/app\/ai\/exam\/result$/, { timeout: 90_000 });
  await expect(page.getByTestId("exam-result-title")).toHaveText(say(lang, "ExamAi.passedTitle"), { timeout: 60_000 });
  await expect(page.getByTestId("exam-earned-band")).toHaveText("AI");
  await expect(page.getByTestId("header-band")).toHaveText("P4");
  await axe(page);
  const calls = await own<{ status: string }>(userId, "select status from ai_project_calls where user_id = $1");
  expect(calls.length).toBe(1 + AI_EXAM_FIXTURE_PROJECT.tests.length);
  expect(calls.every((call) => call.status === "settled")).toBe(true);
});

test("a final project that fails its tests is not passed: E4 says what is missing, the band stays", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const userId = await aiLearner(page, "exam-ai-fail");
  await startAttempt(userId);
  await toProject(page);
  // The starter as it is: it never asks the model, so the project's tests fail.
  await page.getByTestId("exam-submit").click();
  await page.waitForURL(/\/en\/app\/ai\/exam\/result$/, { timeout: 90_000 });
  await expect(page.getByTestId("exam-result-lead")).toContainText(say(lang, "ExamResult.projectTestsLead"));
  await expect(page.getByTestId("exam-result-project-tests")).toContainText(
    `0 of ${AI_EXAM_FIXTURE_PROJECT.tests.length}`,
  );
  await expect(page.getByTestId("exam-result-project-review")).toHaveCount(0);
  await expect(page.getByTestId("header-band")).toHaveText("P4");
  await axe(page);
});

test("past the cap the model is not called, and the page says so", async ({ page }) => {
  test.setTimeout(150_000);
  const userId = await aiLearner(page, "exam-ai-cap");
  await startAttempt(userId);
  await sql(
    `insert into app_settings (key, value) values ('ai_project_cap_eur', '0.1'::jsonb)
     on conflict (key) do update set value = excluded.value`,
  );
  try {
    await toProject(page, "€0.10");
    await typeCode(page, lang, ASK_ONCE("What is a token?"));
    await page.getByTestId("exam-run").click();
    // A call holds the most it could cost: more than the Runs' share of €0.10, so it is refused before the provider.
    await expect(page.getByTestId("exam-ai-runCapReached")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("exam-output")).toContainText("asking");
    await axe(page);
    const calls = await own<{ status: string }>(userId, "select status from ai_project_calls where user_id = $1");
    expect(calls.map((call) => call.status)).toEqual(["refused"]);
  } finally {
    await sql("update app_settings set value = '1'::jsonb where key = 'ai_project_cap_eur'");
  }
});

test("with the model service down the page says so and offers to retry, charging nothing", async ({ page }) => {
  test.setTimeout(150_000);
  const userId = await aiLearner(page, "exam-ai-down");
  await startAttempt(userId);
  await toProject(page);
  // The mock provider answers 503 to this message.
  await typeCode(page, lang, ASK_ONCE("# mock: provider down"));
  await page.getByTestId("exam-run").click();
  await expect(page.getByTestId("exam-ai-unavailable")).toHaveText(say(lang, "ExamAi.unavailable"), {
    timeout: 90_000,
  });
  await expect(page.getByTestId("exam-output")).toContainText("asking");
  await expect(page.getByTestId("exam-ai-budget")).toContainText("€0.00 of €1.00");
  await expect(page.getByTestId("exam-run")).toBeEnabled();
  await axe(page);
  const calls = await own<{ status: string }>(userId, "select status from ai_project_calls where user_id = $1");
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every((call) => call.status === "failed")).toBe(true);
});
