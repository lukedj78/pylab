import { describe, expect, it } from "vitest";
import { localProcessClient } from "../src/server/local-client.ts";
import { createTrustedRunner } from "../src/server/trusted.ts";

const runner = createTrustedRunner({ client: localProcessClient() });

describe("trusted runner with a local python3", () => {
  it("grades output cases like the server sandbox", async () => {
    const result = await runner.run({
      code: "name = input()\nprint(f'hi {name}')\n",
      cases: [
        { name: "ada", stdin: "Ada\n", stdout: "hi Ada" },
        { name: "bob", stdin: "Bob\n", stdout: "hi Ada" },
      ],
      requires: ["f_string", "while"],
    });
    expect(result.status).toBe("ok");
    expect(result.tests.map((test) => test.passed)).toEqual([true, false]);
    expect(result.missing).toEqual(["while"]);
  });

  it("finds the constructs of each program with the harness's rules, null when it does not parse", async () => {
    const found = await runner.constructs([
      "for i in range(3):\n    print(i)\n",
      "def f(:\n",
      "with open('a.txt', 'a') as f:\n    f.write('x')\n",
    ]);
    expect(found[0]).toEqual(expect.arrayContaining(["for", "range"]));
    expect(found[1]).toBeNull();
    expect(found[2]).toEqual(expect.arrayContaining(["open", "with", "append_mode"]));
  });

  it("an example cannot start a process through _posixsubprocess either", async () => {
    const args =
      "[b'/bin/echo', b'escaped'], [b'/bin/echo'], True, (), None, None, -1, -1, -1, -1, -1, -1, -1, -1, True, False, 0, None, None, None, -1, None, True";
    const result = await runner.example({ code: `import _posixsubprocess\n_posixsubprocess.fork_exec(${args})\n` });
    expect(result.status).toBe("ok");
    expect(result.error).toMatch(/^PermissionError: starting a process is not allowed/);
    expect(result.stdout).not.toContain("escaped");
  });

  it("runs an example once and reports the traceback's last line as Python prints it", async () => {
    expect(await runner.example({ code: "print(input())\n", stdin: "hi\n" })).toEqual({
      status: "ok",
      stdout: "hi\n",
      error: null,
    });
    const failed = await runner.example({ code: "import json\nprint('a')\njson.loads('{')\n" });
    expect(failed.stdout).toBe("a\n");
    expect(failed.error).toMatch(/^json\.decoder\.JSONDecodeError: /);
    // As a reader of the traceback sees it: sys.exit is an error, and a message on two lines ends with its second.
    expect((await runner.example({ code: "import sys\nsys.exit(1)\n" })).error).toBe("SystemExit: 1");
    expect((await runner.example({ code: "raise ValueError('one\\ntwo')\n" })).error).toBe("two");
  });

  it("stops an example at the time limit", async () => {
    const quick = createTrustedRunner({
      client: localProcessClient(),
      limits: { timeoutMs: 500, memoryMb: 128, maxOutputBytes: 1024 },
    });
    expect((await quick.example({ code: "while True:\n    pass\n" })).status).toBe("timeout");
  });

  it("scans in batches and keeps the order", async () => {
    const sources = Array.from({ length: 901 }, (_, i) => (i % 2 === 0 ? "x = 1 + 2\n" : "while False:\n    pass\n"));
    const found = await runner.constructs(sources);
    expect(found).toHaveLength(901);
    expect(found[900]).toEqual(["arithmetic"]);
    expect(found[899]).toEqual(["while"]);
  });

  it("refuses a scan whose answer cannot be trusted", async () => {
    const broken = createTrustedRunner({
      client: {
        kind: "local",
        async create() {
          return {
            workdir: "/nowhere",
            async writeFiles() {},
            async runCommand() {
              return { exitCode: 0, stdout: async () => "[[]]", stderr: async () => "" };
            },
            async stop() {},
          };
        },
      },
    });
    await expect(broken.constructs(["a = 1", "b = 2"])).rejects.toThrow("construct scan failed");
  });
});
