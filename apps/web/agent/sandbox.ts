import { DefaultSandbox, defineSandbox } from "eve/sandbox";

/**
 * The agent has no shell or file tools (defaultTools: false), so nothing opens a sandbox today. This file exists so
 * that the day a tool does, it runs in the EU (data_residency "eu") and not in eve's default region, with no network
 * until a tool declares what it needs. Same as Fluently.
 */
export const environment = DefaultSandbox.environment({
  vercel: { region: "fra1" },
  idleTimeoutMs: 5 * 60 * 1000,
});

export default defineSandbox(() => environment.open({ networkPolicy: "deny-all" }));
