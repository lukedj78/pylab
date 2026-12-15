// Copies Pyodide's runtime (the WebAssembly Python, its standard library and the loader) from the pinned npm package
// into public/pyodide/<version>/, so the lesson page loads Python from PyLab's own origin: no CDN at run time, the same
// files in development, in the e2e tests and in production. Runs before `next dev` and `next build`.
//
// It also bundles the worker that runs the learner's code (@pylab/sandbox's pyodide/worker.ts) next to them as
// worker.mjs. Pyodide only runs in a *module* worker, and the bundler's own workers are classic ones, so the page
// starts this file instead: `new Worker("/pyodide/<version>/worker.mjs", { type: "module" })`.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(join(dirname(fileURLToPath(import.meta.url)), "../../../packages/sandbox/package.json"));
const source = dirname(require.resolve("pyodide/package.json"));
const { version } = JSON.parse(await readFile(join(source, "package.json"), "utf8"));
const target = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "pyodide", version);
// Keep in step with the immutable Cache-Control rule in next.config.ts.
const FILES = ["pyodide.asm.mjs", "pyodide.asm.wasm", "pyodide.mjs", "pyodide-lock.json", "python_stdlib.zip"];

await mkdir(target, { recursive: true });
for (const file of FILES) {
  const from = join(source, file);
  const to = join(target, file);
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);
  if (b && b.size === a.size) continue;
  await copyFile(from, to);
}
await build({
  entryPoints: [join(dirname(require.resolve("./package.json")), "src", "pyodide", "worker.ts")],
  outfile: join(target, "worker.mjs"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  // Pyodide's loader is the file beside it, never a second copy in the bundle.
  alias: { pyodide: "./pyodide.mjs" },
  external: ["./pyodide.mjs"],
  logLevel: "warning",
});
console.log(`[pyodide] ${version} and the worker in public/pyodide/${version}`);
