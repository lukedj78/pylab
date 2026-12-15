"use client";

import type { RunRequest, RunResult, SandboxRunner } from "@pylab/sandbox";
import { createPyodideRunner, fromWebWorker, PYODIDE_CDN } from "@pylab/sandbox/browser/runner";
import { useCallback, useEffect, useState } from "react";

/** Pyodide's files are served by PyLab itself (scripts/copy-pyodide.mjs), from the version the package pins. */
const VERSION = /\/v([^/]+)\//.exec(PYODIDE_CDN)?.[1] ?? "";
const INDEX_URL = `/pyodide/${VERSION}/`;

export type PythonState = "loading" | "ready" | "failed";

type Shared = { runner: SandboxRunner & { warmup(): Promise<void> }; ready: Promise<void> };

let shared: Shared | null = null;

function start(): Shared {
  const runner = createPyodideRunner({
    // A module worker, prebuilt beside Pyodide (scripts/copy-pyodide.mjs): Pyodide refuses classic workers.
    createWorker: () => fromWebWorker(new Worker(`${INDEX_URL}worker.mjs`, { type: "module" })),
    indexURL: INDEX_URL,
    // A slow phone on a slow network: give the first download time, then offer the server (X7).
    bootTimeoutMs: 45_000,
  });
  // One quiet second try before the page gives up on the browser (X7): a first boot can run out of time on a cold CDN
  // (right after a deploy), and the second one finds the CDN warm and the files already downloaded in the cache.
  const ready = runner.warmup().catch(() => runner.warmup());
  ready.catch(() => {});
  return { runner, ready };
}

/**
 * Python in the browser for the lesson: one worker for the whole page, warmed up on arrival so the editor turns on
 * when it is ready (2–4 s the first time, then from the browser's cache). `failed` when Pyodide cannot start: the page
 * offers the server instead (X7).
 */
export function usePython() {
  const [state, setState] = useState<PythonState>("loading");
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` restarts Python after a failure (retry).
  useEffect(() => {
    let live = true;
    if (typeof WebAssembly === "undefined" || typeof Worker === "undefined") {
      setState("failed");
      return;
    }
    shared ??= start();
    const current = shared;
    current.ready.then(
      () => live && setState("ready"),
      () => {
        if (shared === current) shared = null;
        if (live) setState("failed");
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const run = useCallback(async (request: RunRequest): Promise<RunResult> => {
    shared ??= start();
    return shared.runner.run(request);
  }, []);

  const retry = useCallback(() => {
    setState("loading");
    setAttempt((n) => n + 1);
  }, []);

  return { state, run, retry };
}

/** Whether the browser is online, kept in step with its online and offline events (X4). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}
