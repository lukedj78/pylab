import { existsSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { estimateCostUsd, eurosToUsd, readUsdPerEur, toAnthropicModelId } from "@pylab/agent-kit";
import { aiProjectRequestSchema } from "@pylab/contracts";
import { buildContent, type ContentData, contentRowsOf, createCurriculum } from "@pylab/curriculum";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { DEFAULT_AI_PROJECT_CAP_EUR, priceOf, routerAiProjectModel } from "@pylab/services";
import { APICallError } from "ai";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * #24, with the real model: the reference solution of each AI exam's final project runs its tests (hidden ones
 * included) twice, calling the model as the exam does, through an endpoint of PyLab's shape on this machine (the same
 * model, request bounds and output budget as /api/ai-project/complete; no database, no token). Each run must pass every
 * test and spend under 30% of the default cap per attempt. Run on a developer's machine, never in CI, with PyLab's own
 * AI credentials from the Vercel project and the export that holds the AI exam:
 *
 *   cd apps/web && vercel env pull .env.local && PYLAB_CONTENT_FILE=<export.json> pnpm test:live:ai-project
 *
 * The rubric half of the criterion is the assessor's live eval: LIVE_TRACK=ai pnpm test:live (same export).
 */
const live = process.env.AI_PROJECT_LIVE === "1";
const envFile = new URL("../.env.local", import.meta.url);
if (live && existsSync(envFile)) process.loadEnvFile(envFile);

function aiProjects() {
  const file = process.env.PYLAB_CONTENT_FILE;
  if (!file) return [];
  const data = JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), "utf8")) as ContentData;
  const curriculum = createCurriculum(buildContent(1, contentRowsOf(data)));
  return curriculum.examForms
    .filter((form) => form.track === "ai" && form.project)
    .flatMap((form) => {
      const item = curriculum.getExamItem(form.project ?? "");
      return item?.kind === "code_exercise" ? [{ version: form.version, item }] : [];
    });
}

describe.skipIf(!live || !process.env.PYLAB_CONTENT_FILE)("the AI exam's final projects (real model)", () => {
  const model = routerAiProjectModel();
  const price = priceOf(model.ref);
  let spentUsd = 0;
  let calls = 0;
  let server: Server;
  let url = "";

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", async () => {
        let json: unknown = null;
        try {
          json = JSON.parse(body);
        } catch {}
        const parsed = aiProjectRequestSchema.safeParse(json);
        if (!parsed.success) return void res.writeHead(400).end(JSON.stringify({ error: "bad_request" }));
        try {
          const reply = await model.call(parsed.data, "live-eval", AbortSignal.timeout(45_000));
          // As the service counts it (ai-project.ts), without the hold's clamp: the eval measures the real cost.
          const costUsd =
            reply.costUsd ??
            estimateCostUsd(
              model.ref.provider === "gateway" ? (toAnthropicModelId(model.ref.modelId) ?? "") : model.ref.modelId,
              { ...reply.usage, cacheReadTokens: 0, cacheWriteTokens: 0 },
            ) ??
            (reply.usage.inputTokens * price.input + reply.usage.outputTokens * price.output) / 1_000_000;
          spentUsd += costUsd;
          calls += 1;
          res.writeHead(200, { "content-type": "application/json" }).end(
            JSON.stringify({
              model: reply.model,
              text: reply.text,
              data: reply.data ?? null,
              toolCalls: reply.toolCalls,
              stopReason: reply.toolCalls.length > 0 ? "tool_use" : "end_turn",
              usage: { ...reply.usage, costUsd },
            }),
          );
        } catch (error) {
          const status = APICallError.isInstance(error) ? error.statusCode : undefined;
          if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
            console.error(`[live] the model refused a request (${status})`);
            return void res.writeHead(400).end(JSON.stringify({ error: "refused_by_model" }));
          }
          console.error(`[live] the model did not answer (${error instanceof Error ? error.name : "error"})`);
          res.writeHead(503).end(JSON.stringify({ error: "unavailable" }));
        }
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/ai-project/complete`;
  });
  afterAll(() => new Promise((done) => server.close(done)));

  it("passes every test twice with the reference solution, under 30% of the default cap per run", async () => {
    const runner = createServerRunner({ client: localProcessClient() });
    const capUsd = eurosToUsd(DEFAULT_AI_PROJECT_CAP_EUR, readUsdPerEur());
    const projects = aiProjects();
    expect(projects).toHaveLength(3);
    const report: string[] = [];
    for (const { version, item } of projects) {
      for (const run of [1, 2]) {
        const before = { spentUsd, calls };
        const result = await runner.run(
          {
            code: item.solution,
            cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
          },
          { aiGateway: { url, token: "live-eval" } },
        );
        const passed = result.tests.filter((test) => test.passed).length;
        const share = (spentUsd - before.spentUsd) / capUsd;
        // Numbers only: the project's text and outputs never go to a log.
        report.push(
          `AI v${version} run ${run}: ${passed}/${item.tests.length} tests, ${calls - before.calls} calls, ${(share * 100).toFixed(1)}% of the cap`,
        );
        expect(passed, `AI v${version} run ${run}`).toBe(item.tests.length);
        expect(share, `AI v${version} run ${run}`).toBeLessThan(0.3);
      }
    }
    console.info(report.join("\n"));
  }, 900_000);
});
