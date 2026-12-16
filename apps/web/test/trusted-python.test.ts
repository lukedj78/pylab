import { type ChildProcess, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createTrustedRunner, pythonFunctionClient, signPythonFunctionRequest } from "@pylab/sandbox/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The deployment's trusted Python function (api/trusted_python.py, #7), served locally with http.server the way the
// Vercel Python runtime calls its `handler`, then driven through the trusted runner as the content checks drive it.

const FUNCTION = fileURLToPath(new URL("../api/trusted_python.py", import.meta.url));
const SECRET = "test-only-cron-secret-for-the-trusted-function";

let server: ChildProcess;
let url = "";

beforeAll(async () => {
  const serve = [
    "import importlib.util, sys",
    "from http.server import ThreadingHTTPServer",
    "spec = importlib.util.spec_from_file_location('trusted_python', sys.argv[1])",
    "module = importlib.util.module_from_spec(spec)",
    "spec.loader.exec_module(module)",
    "server = ThreadingHTTPServer(('127.0.0.1', 0), module.handler)",
    "print(server.server_address[1], flush=True)",
    "server.serve_forever()",
  ].join("\n");
  // The function's own environment holds secrets, as on Vercel: none of them may reach the program it runs.
  server = spawn("python3", ["-c", serve, FUNCTION], {
    env: {
      PATH: process.env.PATH,
      CRON_SECRET: SECRET,
      DATABASE_URL: "postgres://secret@db/pylab",
    } as Partial<NodeJS.ProcessEnv> as NodeJS.ProcessEnv,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const port = await new Promise<string>((resolve) =>
    server.stdout?.once("data", (data) => resolve(String(data).trim())),
  );
  url = `http://127.0.0.1:${port}/`;
});

afterAll(() => {
  server?.kill();
});

const runner = () => createTrustedRunner({ client: pythonFunctionClient({ url, secret: SECRET }) });

async function post(body: string, signature?: string) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(signature ? { "X-PyLab-Signature": signature } : {}) },
    body,
  });
  return response.status;
}

const now = () => Date.now() / 1000;
const ping = JSON.stringify({
  files: [{ path: "main.py", content: "print(1)" }],
  args: ["-I", "{workdir}/main.py"],
  timeoutMs: 1000,
});

describe("the trusted Python function", () => {
  it("grades, scans and runs examples like the local trusted runner", async () => {
    const result = await runner().run({
      code: "print(int(input()) * 2)\n",
      cases: [
        { name: "a", stdin: "2\n", stdout: "4" },
        { name: "b", stdin: "3\n", stdout: "7" },
      ],
    });
    expect(result.status).toBe("ok");
    expect(result.tests.map((test) => test.passed)).toEqual([true, false]);
    expect(await runner().constructs(["for i in range(2):\n    pass\n", "def ("])).toEqual([["for", "range"], null]);
    expect(await runner().example({ code: "print('a')\n1/0\n" })).toEqual({
      status: "ok",
      stdout: "a\n",
      error: "ZeroDivisionError: division by zero",
    });
  });

  it("runs the program with an empty environment: no secret of the function reaches it", async () => {
    const result = await runner().run({
      code: "import os\nprint(sorted(k for k in os.environ if k not in ('LC_CTYPE', 'LD_LIBRARY_PATH')))\n",
      cases: [{ name: "env", stdout: "['MALLOC_ARENA_MAX', 'PATH']" }],
    });
    expect(result.tests[0]?.passed).toBe(true);
  });

  it("stops a run at its time limit", async () => {
    const quick = createTrustedRunner({
      client: pythonFunctionClient({ url, secret: SECRET }),
      limits: { timeoutMs: 500, memoryMb: 128, maxOutputBytes: 1024 },
    });
    expect((await quick.run({ code: "while True:\n    pass\n", cases: [{ name: "x", stdout: "" }] })).status).toBe(
      "timeout",
    );
  });

  it("refuses a request that is not signed, signed with another secret, or too old", async () => {
    expect(await post(ping, signPythonFunctionRequest(SECRET, ping, now()))).toBe(200);
    expect(await post(ping)).toBe(401);
    expect(await post(ping, signPythonFunctionRequest("another-secret", ping, now()))).toBe(401);
    expect(await post(ping, signPythonFunctionRequest(SECRET, ping, now() - 600))).toBe(401);
    // A signature is for one body: changing the program breaks it.
    expect(await post(ping.replace("print(1)", "print(2)"), signPythonFunctionRequest(SECRET, ping, now()))).toBe(401);
  });

  it("refuses anything but interpreter flags and its own files on the command line", async () => {
    const signed = (body: object) => {
      const text = JSON.stringify(body);
      return post(text, signPythonFunctionRequest(SECRET, text, now()));
    };
    const files = [{ path: "main.py", content: "print(1)" }];
    expect(await signed({ files, args: ["-c", "print(1)"], timeoutMs: 1000 })).toBe(400);
    expect(await signed({ files, args: ["/etc/passwd"], timeoutMs: 1000 })).toBe(400);
    expect(await signed({ files, args: ["{workdir}/other.py"], timeoutMs: 1000 })).toBe(400);
    expect(
      await signed({ files: [{ path: "../x.py", content: "" }], args: ["{workdir}/../x.py"], timeoutMs: 1000 }),
    ).toBe(400);
    expect(await signed({ files, args: ["{workdir}/main.py"], env: { DATABASE_URL: "x" }, timeoutMs: 1000 })).toBe(400);
    expect(await signed({ files, args: ["{workdir}/main.py"], timeoutMs: 999_999 })).toBe(400);
  });

  it("refuses everything when the deployment has no secret", async () => {
    expect(() => pythonFunctionClient({ url, secret: "" })).toThrow("CRON_SECRET");
  });
});
