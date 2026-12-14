// The e2e's stand-in for the model provider: an OpenAI-compatible endpoint with a fixed reply (the same mock as the
// agent evals), so the tutor's model path runs in a real browser with no provider, no key, no network and no cost.
// The playwright config starts it and points the app at it; GET /__requests lists what the app sent to the "model".
import { startMockOpenAI } from "../evals/mock-openai.mjs";

const port = Number(process.env.E2E_MODEL_PORT ?? 4798);
await startMockOpenAI(port);
console.log(`mock model on ${port}`);
