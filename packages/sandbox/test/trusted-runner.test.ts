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
