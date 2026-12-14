// `pnpm --filter @pylab/web eval` (or `pnpm eval` at the root): starts the mock OpenAI-compatible endpoint, points
// the ModelRouter at it through configuration only, and runs `eve eval --strict`. No network, no key, no cost.
import { spawn } from "node:child_process";
import { startMockOpenAI } from "./mock-openai.mjs";

const port = Number(process.env.MOCK_OPENAI_PORT ?? 4799);
const { server } = await startMockOpenAI(port);
const env = {
  ...process.env,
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
  process.exit(code ?? 1);
});
