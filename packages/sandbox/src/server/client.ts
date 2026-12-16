/**
 * The few sandbox operations the server runner needs. `vercelSandboxClient`
 * implements them with @vercel/sandbox; `localProcessClient` implements them
 * with a local python3 for development and tests.
 */
/**
 * No network at all, or (the AI exam's final project, #20) one host only, PyLab's model endpoint: every other address
 * is refused by the sandbox's firewall.
 */
export type SandboxNetwork = "deny-all" | { readonly allowHost: string };

export interface SandboxCreateParams {
  region: string;
  networkPolicy: SandboxNetwork;
  vcpus: number;
  /** Lifetime of the whole sandbox, a backstop on top of the command timeout. */
  timeoutMs: number;
  tags: Record<string, string>;
}

export interface SandboxCommandParams {
  cmd: string;
  args: string[];
  cwd: string;
  /** Killed with SIGKILL after this long. */
  timeoutMs: number;
  /** Extra environment variables for the command. Nothing else from the host reaches it. */
  env?: Record<string, string>;
  signal?: AbortSignal;
}

export interface SandboxCommandResult {
  exitCode: number;
  stdout(): Promise<string>;
  stderr(): Promise<string>;
}

export interface SandboxHandle {
  /** Root of the sandbox's working directory, used for both files and cwd. */
  readonly workdir: string;
  writeFiles(files: { path: string; content: string }[]): Promise<void>;
  runCommand(params: SandboxCommandParams): Promise<SandboxCommandResult>;
  stop(): Promise<void>;
}

export interface SandboxClient {
  readonly kind: "vercel" | "local";
  create(params: SandboxCreateParams, signal?: AbortSignal): Promise<SandboxHandle>;
}
