// `pnpm --filter @pylab/web eval` (or `pnpm eval` at the root): starts the mock OpenAI-compatible endpoint, points
// the ModelRouter at it through configuration only, and runs `eve eval --strict`. No network, no key, no cost.
// The answer guard reads the curriculum from the database (#207): the eval gets the end-to-end tests' throwaway
// Postgres (PGlite in memory) seeded with the fake curriculum, never a real database.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startMockOpenAI } from "./mock-openai.mjs";

const port = Number(process.env.MOCK_OPENAI_PORT ?? 4799);
const dbPort = Number(process.env.EVAL_DB_PORT ?? 54339);
const { server } = await startMockOpenAI(port);

const database = spawn(
  process.execPath,
  ["--experimental-strip-types", fileURLToPath(new URL("../../../packages/db/scripts/e2e-server.ts", import.meta.url))],
  {
    env: {
      ...process.env,
      E2E_DB_PORT: String(dbPort),
      E2E_CONTENT_SEED: fileURLToPath(
        new URL("../../../packages/services/scripts/seed-fake-content.ts", import.meta.url),
      ),
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
await new Promise((resolve, reject) => {
  database.once("exit", (code) => reject(new Error(`the eval database exited with ${code}`)));
  database.stdout.on("data", (chunk) => {
    if (String(chunk).includes("ready")) resolve(undefined);
  });
});

const env = {
  ...process.env,
  DATABASE_URL: `postgres://postgres@127.0.0.1:${dbPort}/postgres`,
  MOCK_OPENAI_PORT: String(port),
  AI_PROVIDERS_ALLOWED: "openai-compatible",
  AI_OPENAI_COMPATIBLE_BASE_URL: `http://127.0.0.1:${port}/v1`,
  AI_OPENAI_COMPATIBLE_API_KEY: "eval-not-a-key",
  AI_MODEL_DEFAULT: "openai-compatible:mock-model",
  AI_CONTEXT_WINDOW_DEFAULT: "128000",
};
const child = spawn("eve", ["eval", "--strict", ...process.argv.slice(2)], { env, stdio: "inherit", shell: false });
child.on("exit", (code) => {
  server.close();
  database.removeAllListeners("exit");
  database.kill("SIGTERM");
  process.exit(code ?? 1);
});
