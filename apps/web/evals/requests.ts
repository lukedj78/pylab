/** What the agent sent to the mock model (evals/mock-openai.mjs), most recent last. */
export type ChatRequest = {
  model: string;
  messages?: { role: string; content?: unknown }[];
  tools?: { function?: { name?: string } }[];
};

export async function modelRequests(): Promise<ChatRequest[]> {
  const port = process.env.MOCK_OPENAI_PORT ?? "4799";
  return (await (await fetch(`http://127.0.0.1:${port}/__requests`)).json()) as ChatRequest[];
}

export const offeredTools = (request: ChatRequest | undefined) =>
  (request?.tools ?? []).map((tool) => tool.function?.name ?? "");
