import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { AiProjectRequest } from "@pylab/contracts";
import { AI_EXAM_FIXTURE_FORMS, AI_EXAM_FIXTURE_PROJECT, createCurriculum } from "@pylab/curriculum";
import {
  aiProjectCallRepository,
  type Db,
  examRepository,
  lessonProgressRepository,
  profileRepository,
  schema,
} from "@pylab/db";
import { AI_RUBRIC_CRITERIA, EXAM_RULES_VERSION } from "@pylab/exam";
import { aiModuleSteps } from "@pylab/paths";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { APICallError } from "ai";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AI_PROJECT_RUN_SHARE,
  AI_PROJECT_TOKEN_TTL_MS,
  type AiProjectModel,
  type AiProjectModelReply,
  AiServiceUnavailableError,
  aiProjectCapUsd,
  answerExam,
  assessFinalProject,
  completeAiProjectCall,
  type ExamAnswer,
  getAiTrack,
  getExamOutcome,
  getExamStatus,
  getExamView,
  highestCostUsd,
  memoryAnalytics,
  newAiProjectRun,
  priceOf,
  type RubricAssessor,
  runAiProject,
  setAiProjectCap,
  setAnalyticsAdapter,
  startExam,
} from "../src/index.ts";
import { fake, seedCurriculum } from "./support.ts";

/**
 * #20, the AI track's exam and its final project with a real model: the program runs in the local sandbox and calls
 * PyLab's endpoint (a local HTTP server here, the same code as the app's route) through `pylab_ai`; the endpoint calls a
 * fake provider that bills. The exam is the stand-in AI form (P2 items and a project that asks the model once).
 */
const curriculum = createCurriculum({
  ...fake,
  examItems: [...fake.examItems, AI_EXAM_FIXTURE_PROJECT],
  examForms: [...fake.examForms, ...AI_EXAM_FIXTURE_FORMS],
});
const PROJECT = AI_EXAM_FIXTURE_PROJECT;
const anna = { userId: "user-a" };
const ADMIN = { userId: "admin-1", role: "admin" };
const ai = { track: "ai" as const };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified, role) values
    ('user-a', 'Anna', 'anna@a.test', true, null), ('admin-1', 'Ada', 'ada@a.test', true, 'admin')`);
  await seedCurriculum(owner, curriculum);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

/** A learner who passed the P3 exam (the track is open), with the AI modules in `done` finished. */
async function learner(db: Db, done: readonly string[] = ["a1", "a2", "a3", "a4"]) {
  await profileRepository.upsert(db, anna.userId, { earnedBand: "P4", overallBand: "P4", currentPath: "P3_P4" });
  for (const module of curriculum.aiModules.filter((m) => done.includes(m.id))) {
    for (const step of aiModuleSteps(module)) await lessonProgressRepository.advance(db, anna.userId, step.id, 3, true);
  }
}

// ── The fake provider: it bills each call, can be slow, and can be down ───────────────────────────────────────────

const REF = { provider: "anthropic" as const, modelId: "claude-haiku-4-5" };
const MAX_OUTPUT = 2000;
type Provider = { calls: AiProjectRequest[]; down: boolean; reject: boolean; costUsd: number; delayMs: number };
let provider: Provider;
const model: AiProjectModel = {
  ref: REF,
  maxOutputTokens: MAX_OUTPUT,
  async call(request) {
    provider.calls.push(request);
    if (provider.delayMs) await new Promise((resolve) => setTimeout(resolve, provider.delayMs));
    if (provider.down) throw new Error("provider down");
    if (provider.reject) {
      throw new APICallError({
        message: "bad schema",
        url: "https://provider.test",
        requestBodyValues: {},
        statusCode: 400,
      });
    }
    const reply: AiProjectModelReply = {
      model: REF.modelId,
      text: "A short answer.",
      data: null,
      toolCalls: [],
      usage: { inputTokens: 40, outputTokens: 12 },
      costUsd: provider.costUsd,
    };
    return reply;
  },
};

// ── PyLab's endpoint, as the app's route serves it ─────────────────────────────────────────────────────────────────

let db: Db;
let server: Server;
const env = process.env;
const saved = { endpoint: env.AI_PROJECT_ENDPOINT, secret: env.BETTER_AUTH_SECRET };

beforeAll(async () => {
  env.BETTER_AUTH_SECRET ??= "a-test-secret-that-is-long-enough-for-hmac";
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", async () => {
      const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
      try {
        const answer = await completeAiProjectCall(token, JSON.parse(body), { db, model, log: quiet });
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer));
      } catch (error) {
        const status = (error as { status?: number }).status ?? 503;
        const code = (error as { code?: string }).code ?? "unavailable";
        res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ error: code }));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  env.AI_PROJECT_ENDPOINT = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/ai-project/complete`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  if (saved.endpoint === undefined) delete env.AI_PROJECT_ENDPOINT;
  else env.AI_PROJECT_ENDPOINT = saved.endpoint;
  if (saved.secret === undefined) delete env.BETTER_AUTH_SECRET;
});

const quiet = { error: () => {}, warn: () => {} };
const runner = createServerRunner({ client: localProcessClient() });
let analytics: ReturnType<typeof memoryAnalytics>;

beforeEach(async () => {
  provider = { calls: [], down: false, reject: false, costUsd: 0.002, delayMs: 0 };
  analytics = memoryAnalytics();
  setAnalyticsAdapter(analytics);
  db = await database();
});
afterEach(() => setAnalyticsAdapter(undefined));

// ── Sitting the exam ────────────────────────────────────────────────────────────────────────────────────────────────

function answerTo(attemptId: string, itemId: string, code = PROJECT.solution): ExamAnswer {
  const item = curriculum.getExamItem(itemId);
  if (!item) throw new Error(itemId);
  if ("answer" in item) return { attemptId, itemId, kind: "choice", choice: item.answer };
  if (itemId === PROJECT.id) return { attemptId, itemId, kind: "code", code };
  return { attemptId, itemId, kind: "code", code: item.solution };
}

/** Starts the AI exam and answers parts 1–3 right; stops at the project, which the test hands in. */
async function toProject() {
  const { attemptId } = await startExam(anna, { db, ...ai, seed: 1 });
  for (;;) {
    const view = await getExamView(anna, { db, ...ai });
    if (view.kind !== "item") throw new Error(view.kind);
    if (view.project) return attemptId;
    await answerExam(anna, answerTo(attemptId, view.item.id), { db, runner, log: quiet, ...ai });
  }
}

const MET = {
  criteria: AI_RUBRIC_CRITERIA.map((criterion) => ({
    criterion,
    met: true,
    line: 3,
    function: null,
    note: "Clear.",
  })),
};
const assessor: RubricAssessor = async () => MET;
const settled = async (attemptId: string) =>
  (await aiProjectCallRepository.ofAttempt(db, anna.userId, attemptId)).filter((call) => call.status === "settled");

describe("the AI exam opens after A4 (#20)", () => {
  it("is not ready until A1–A4 are done, and leaves the Python exam as it was", async () => {
    await learner(db, ["a1", "a2", "a3"]);
    const python = await getExamStatus(anna, { db });
    expect((await getExamStatus(anna, { db, ...ai })).kind).toBe("not_ready");
    await learner(db);
    expect(await getExamStatus(anna, { db, ...ai })).toMatchObject({ kind: "ready", band: "P3" });
    expect(await getExamStatus(anna, { db })).toEqual(python);
  });

  it("stays closed without the track (the P3 exam not passed)", async () => {
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P3", currentPath: "P3_P4" });
    expect((await getExamStatus(anna, { db, ...ai })).kind).toBe("no_path");
  });
});

describe("the final project calls the real model through PyLab (#20)", () => {
  it("passes an attempt: the program's calls are billed per attempt, the events go out, the band does not move", async () => {
    await learner(db);
    const attemptId = await toProject();
    expect(analytics.events.filter((e) => e.event === "ai_project_started")).toHaveLength(1);

    // Run (E2): on the server, on the example's input, against the run share of the cap.
    const run = await runAiProject(anna, { attemptId, code: PROJECT.solution }, { db, runner });
    expect(run).toMatchObject({ status: "ok", capReached: false, unavailable: false, capEur: 1 });
    expect(run.stdout.trim()).toBe(PROJECT.tests[0]?.stdout);
    expect(run.spentEur).toBeGreaterThan(0);

    // The hand-in runs every test, each calling the model once.
    const handIn = await answerExam(anna, answerTo(attemptId, PROJECT.id), { db, runner, log: quiet, ...ai });
    expect(handIn).toEqual({ done: true, assessing: true, track: "ai" });
    expect(provider.calls).toHaveLength(1 + PROJECT.tests.length);
    expect(provider.calls.every((request) => request.messages.at(-1)?.role === "user")).toBe(true);
    const calls = await settled(attemptId);
    expect(calls).toHaveLength(1 + PROJECT.tests.length);
    expect(calls.reduce((sum, call) => sum + (call.costUsd ?? 0), 0)).toBeCloseTo(0.002 * calls.length, 8);
    const [submitted] = analytics.events.filter((e) => e.event === "ai_project_submitted");
    expect(submitted?.properties).toMatchObject({
      attemptId,
      passed: true,
      testsPassed: PROJECT.tests.length,
      testsTotal: PROJECT.tests.length,
      modelCalls: calls.length,
    });

    // The token dies with the hand-in: a call after it is refused, and nothing is held.
    const late = newAiProjectRun({ attemptId, userId: anna.userId, phase: "run" });
    await expect(
      completeAiProjectCall(late.token, { messages: [{ role: "user", content: "hi" }] }, { db, model, log: quiet }),
    ).rejects.toMatchObject({ code: "unauthorized", status: 401 });

    expect(await assessFinalProject(anna, {}, { db, assessor, log: quiet, ...ai })).toBe("finished");
    const outcome = await getExamOutcome(anna, { db, ...ai });
    expect(outcome).toMatchObject({ track: "ai", band: "P3", target: "P3", promoted: true, nextPath: null });
    expect(analytics.events.filter((e) => e.event === "ai_exam_passed")).toHaveLength(1);
    expect(analytics.events.filter((e) => e.event === "exam_passed")).toEqual([]);
    // Passing it completes the track and never moves the Python band.
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P4", overallBand: "P4" });
    expect((await getAiTrack(anna, { db })).state.kind).toBe("completed");
    expect(await getExamStatus(anna, { db, ...ai })).toMatchObject({ kind: "passed", completed: true });
  }, 120_000);

  it("refuses calls past the cap with a clear error, and the spend never passes it", async () => {
    await learner(db);
    const attemptId = await toProject();
    await setAiProjectCap(ADMIN, "0.10", db);
    // Each call holds its highest cost: the runs' share of 0.10 € holds a few calls, then the endpoint refuses.
    const request = { messages: [{ role: "user" as const, content: "What is a token?" }] };
    const hold = highestCostUsd(request, priceOf(REF), MAX_OUTPUT);
    provider.costUsd = hold * 10; // A provider billing more than it held is counted at the hold.
    const { token } = newAiProjectRun({ attemptId, userId: anna.userId, phase: "run" });
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () => completeAiProjectCall(token, request, { db, model, log: quiet })),
    );
    const refused = results.filter((r) => r.status === "rejected");
    expect(refused.length).toBeGreaterThan(0);
    for (const r of refused)
      expect((r as PromiseRejectedResult).reason).toMatchObject({ code: "cap_reached", status: 402 });
    const spent = await aiProjectCallRepository.spent(db, anna.userId, attemptId);
    const capUsd = await aiProjectCapUsd(db);
    expect(spent).toBeLessThanOrEqual(capUsd * AI_PROJECT_RUN_SHARE + 1e-9);

    // The program sees the cap as BudgetExceededError; the page says the cap was reached.
    const code = [
      "import pylab_ai",
      "try:",
      '    pylab_ai.complete([{"role": "user", "content": input()}])',
      "except pylab_ai.BudgetExceededError:",
      '    print("cap")',
    ].join("\n");
    const run = await runAiProject(anna, { attemptId, code }, { db, runner });
    expect(run).toMatchObject({ status: "ok", capReached: true, unavailable: false });
    expect(run.stdout.trim()).toBe("cap");
  }, 120_000);

  it("holds parallel calls: together they never pass the cap", async () => {
    await learner(db);
    const attemptId = await toProject();
    await setAiProjectCap(ADMIN, "0.10", db);
    provider.delayMs = 30;
    const request = { messages: [{ role: "user" as const, content: "x".repeat(4000) }] };
    provider.costUsd = highestCostUsd(request, priceOf(REF), MAX_OUTPUT);
    const { token } = newAiProjectRun({ attemptId, userId: anna.userId, phase: "hand_in" });
    await Promise.allSettled(
      Array.from({ length: 40 }, () => completeAiProjectCall(token, request, { db, model, log: quiet })),
    );
    const capUsd = await aiProjectCapUsd(db);
    expect(await aiProjectCallRepository.spent(db, anna.userId, attemptId)).toBeLessThanOrEqual(capUsd + 1e-9);
    expect((await settled(attemptId)).length).toBeLessThan(40);
  }, 60_000);

  it("says the service is down, invents nothing, and the failed calls do not count", async () => {
    await learner(db);
    const attemptId = await toProject();
    provider.down = true;
    const run = await runAiProject(anna, { attemptId, code: PROJECT.solution }, { db, runner });
    expect(run).toMatchObject({ unavailable: true, capReached: false, spentEur: 0 });
    expect(run.stdout).toBe("");
    await expect(
      answerExam(anna, answerTo(attemptId, PROJECT.id), { db, runner, log: quiet, ...ai }),
    ).rejects.toBeInstanceOf(AiServiceUnavailableError);
    // Nothing recorded: the project is still open, and a retry once the service is back is graded.
    expect(await aiProjectCallRepository.spent(db, anna.userId, attemptId)).toBe(0);
    expect((await getExamView(anna, { db, ...ai })).kind).toBe("item");
    provider.down = false;
    expect(await answerExam(anna, answerTo(attemptId, PROJECT.id), { db, runner, log: quiet, ...ai })).toMatchObject({
      done: true,
    });
  }, 120_000);

  it("grades a hand-in whose request the provider rejects: the program's mistake, not an outage", async () => {
    await learner(db);
    const attemptId = await toProject();
    provider.reject = true;
    const run = await runAiProject(anna, { attemptId, code: PROJECT.solution }, { db, runner });
    expect(run).toMatchObject({ unavailable: false, capReached: false, spentEur: 0 });
    const handIn = await answerExam(anna, answerTo(attemptId, PROJECT.id), { db, runner, log: quiet, ...ai });
    expect(handIn).toMatchObject({ done: true });
    const statuses = (await aiProjectCallRepository.ofAttempt(db, anna.userId, attemptId)).map((call) => call.status);
    expect(statuses.every((status) => status === "rejected")).toBe(true);
  }, 120_000);

  it("stops the Runs when the project's time is over, and keeps one refused row per run past the cap", async () => {
    await learner(db);
    const attemptId = await toProject();
    const request = { messages: [{ role: "user" as const, content: "hi" }] };
    const late = new Date(Date.now() + 3 * 60 * 60_000);
    const run = newAiProjectRun({ attemptId, userId: anna.userId, phase: "run" }, late);
    await expect(completeAiProjectCall(run.token, request, { db, model, log: quiet, now: late })).rejects.toMatchObject(
      { status: 401 },
    );
    // The hand-in, sent when time runs out, still calls the model until it is recorded.
    const handIn = newAiProjectRun({ attemptId, userId: anna.userId, phase: "hand_in" }, late);
    await expect(
      completeAiProjectCall(handIn.token, request, { db, model, log: quiet, now: late }),
    ).resolves.toBeTruthy();

    await setAiProjectCap(ADMIN, "0.10", db);
    provider.costUsd = 1;
    const { token } = newAiProjectRun({ attemptId, userId: anna.userId, phase: "run" });
    for (let i = 0; i < 5; i++)
      await completeAiProjectCall(token, request, { db, model, log: quiet }).catch(() => null);
    const refused = (await aiProjectCallRepository.ofAttempt(db, anna.userId, attemptId)).filter(
      (call) => call.status === "refused",
    );
    expect(refused).toHaveLength(1);
  }, 60_000);

  it("takes only its own attempt's token, while it is fresh", async () => {
    await learner(db);
    const attemptId = await toProject();
    const request = { messages: [{ role: "user" as const, content: "hi" }] };
    const now = new Date();
    const { token } = newAiProjectRun({ attemptId, userId: anna.userId, phase: "run" }, now);
    const call = (t: string, at = now) => completeAiProjectCall(t, request, { db, model, log: quiet, now: at });
    await expect(call(token)).resolves.toMatchObject({ text: "A short answer." });
    const expired = new Date(now.getTime() + AI_PROJECT_TOKEN_TTL_MS + 1);
    await expect(call(token, expired)).rejects.toMatchObject({ status: 401 });
    await expect(call(`${token.slice(0, -2)}xx`)).rejects.toMatchObject({ status: 401 });
    const other = newAiProjectRun({ attemptId: crypto.randomUUID(), userId: anna.userId, phase: "run" }, now);
    await expect(call(other.token)).rejects.toMatchObject({ status: 401 });
    // A Python exam attempt has no project to call for.
    const { attempt } = await examRepository.start(db, anna.userId, {
      band: "P2",
      version: 1,
      rulesVersion: EXAM_RULES_VERSION,
      carried: [],
    });
    const python = newAiProjectRun({ attemptId: attempt.id, userId: anna.userId, phase: "run" }, now);
    await expect(call(python.token)).rejects.toMatchObject({ status: 401 });
    await expect(call(token, now)).resolves.toBeTruthy();
    // A request pylab_ai never sends is refused before anything is held.
    await expect(completeAiProjectCall(token, { messages: [] }, { db, model, log: quiet, now })).rejects.toMatchObject({
      status: 400,
    });
    expect(provider.calls).toHaveLength(2);
  }, 60_000);
});
