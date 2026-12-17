import { type ChildProcess, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createTrustedRunner, pythonFunctionClient, signPythonFunctionRequest } from "@pylab/sandbox/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The deployment's trusted Python function (api/trusted_python.py, #7), served locally with http.server the way the
// Vercel Python runtime calls its `handler`, then driven through the trusted runner as the content checks drive it.

const FUNCTION = fileURLToPath(new URL("../api/trusted_python.py", import.meta.url));
const SECRET = "test-only-auth-secret-for-the-trusted-function";
const DEPLOYMENT = "dpl_test";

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
      BETTER_AUTH_SECRET: SECRET,
      VERCEL_DEPLOYMENT_ID: DEPLOYMENT,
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

const runner = () =>
  createTrustedRunner({ client: pythonFunctionClient({ url, secret: SECRET, deployment: DEPLOYMENT }) });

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
  files: [
    { path: "scan.py", content: "print(1)" },
    { path: "sources.json", content: "[]" },
  ],
  args: ["-I", "-X", "utf8", "{workdir}/scan.py", "{workdir}/sources.json"],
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
      client: pythonFunctionClient({ url, secret: SECRET, deployment: DEPLOYMENT }),
      limits: { timeoutMs: 500, memoryMb: 128, maxOutputBytes: 1024 },
    });
    expect((await quick.run({ code: "while True:\n    pass\n", cases: [{ name: "x", stdout: "" }] })).status).toBe(
      "timeout",
    );
  });

  it("refuses a request that is not signed, signed with another secret, or too old", async () => {
    expect(await post(ping, signPythonFunctionRequest(SECRET, DEPLOYMENT, ping, now()))).toBe(200);
    expect(await post(ping)).toBe(401);
    expect(await post(ping, signPythonFunctionRequest("another-secret", DEPLOYMENT, ping, now()))).toBe(401);
    expect(await post(ping, signPythonFunctionRequest(SECRET, DEPLOYMENT, ping, now() - 600))).toBe(401);
    // Another deployment (a preview, an older production) cannot sign for this one.
    expect(await post(ping, signPythonFunctionRequest(SECRET, "dpl_other", ping, now()))).toBe(401);
    // A signature is for one body: changing the program breaks it.
    expect(
      await post(ping.replace("print(1)", "print(2)"), signPythonFunctionRequest(SECRET, DEPLOYMENT, ping, now())),
    ).toBe(401);
  });

  it("runs only the runner's own scripts on a JSON file of the request, nothing else", async () => {
    const signed = (body: object) => {
      const text = JSON.stringify(body);
      return post(text, signPythonFunctionRequest(SECRET, DEPLOYMENT, text, now()));
    };
    const files = [
      { path: "harness.py", content: "print(1)" },
      { path: "request.json", content: "{}" },
    ];
    const args = ["-I", "-X", "utf8", "{workdir}/harness.py", "{workdir}/request.json"];
    expect(await signed({ files, args, timeoutMs: 1000 })).toBe(200);
    expect(await signed({ files, args: ["-c", "print(1)"], timeoutMs: 1000 })).toBe(400);
    expect(
      await signed({ files, args: ["-I", "-X", "utf8", "/etc/passwd", "{workdir}/request.json"], timeoutMs: 1000 }),
    ).toBe(400);
    expect(
      await signed({
        files,
        args: ["-I", "-X", "{workdir}/harness.py", "utf8", "{workdir}/request.json"],
        timeoutMs: 1000,
      }),
    ).toBe(400);
    expect(await signed({ files, args: [["x"]], timeoutMs: 1000 })).toBe(400);
    const other = [{ path: "main.py", content: "print(1)" }, files[1]];
    expect(
      await signed({
        files: other,
        args: ["-I", "-X", "utf8", "{workdir}/main.py", "{workdir}/request.json"],
        timeoutMs: 1000,
      }),
    ).toBe(400);
    expect(await signed({ files: [...files, { path: "harness.py", content: "" }], args, timeoutMs: 1000 })).toBe(400);
    expect(await signed({ files: [{ path: "harness.py\n", content: "" }, files[1]], args, timeoutMs: 1000 })).toBe(400);
    expect(
      await signed({
        files: [{ path: "../x.py", content: "" }],
        args: ["-I", "-X", "utf8", "{workdir}/../x.py", "{workdir}/request.json"],
        timeoutMs: 1000,
      }),
    ).toBe(400);
    expect(await signed({ files, args, env: { DATABASE_URL: "x" }, timeoutMs: 1000 })).toBe(400);
    expect(await signed({ files, args, timeoutMs: 999_999 })).toBe(400);
  });

  it("answers malformed headers instead of dropping the connection", async () => {
    const stamp = String(Math.floor(now()));
    for (const signature of ["t=²,v1=00", `t=${"9".repeat(5000)},v1=00`, `t=${stamp},v1=é`, "garbage"]) {
      expect(await post(ping, signature)).toBe(401);
    }
  });

  it("keeps an example away from /proc, where the function's own environment is", async () => {
    const result = await runner().example({ code: "import os\nprint(open(f'/proc/{os.getppid()}/environ').read())\n" });
    expect(result.error).toMatch(/^PermissionError: /);
    expect(result.stdout).toBe("");
  });

  it("refuses everything when the deployment has no secret", async () => {
    expect(() => pythonFunctionClient({ url, secret: "", deployment: DEPLOYMENT })).toThrow("BETTER_AUTH_SECRET");
  });
});
