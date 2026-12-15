import { describe, expect, it } from "vitest";
import type { SandboxRunner } from "../../src/types.ts";

/**
 * Async and threaded programs (bands P4 and P5) on the server runner (#163). Pyodide runs neither — `asyncio.run`
 * needs WebAssembly stack switching and threads never start — so items that use them are server-only.
 */
export function concurrencySuite(
  name: string,
  getRunner: () => SandboxRunner,
  options: { timeoutMs: number; overheadMs?: number },
) {
  const limit = options.timeoutMs + (options.overheadMs ?? 4_000) + 6_000;
  const cases = (code: string, stdout: string) => getRunner().run({ code, cases: [{ name: "case", stdout }] });

  describe(`${name}: async and threads`, { timeout: limit }, () => {
    it("runs asyncio.run with gather and a queue", async () => {
      const result = await cases(
        [
          "import asyncio",
          "async def double(x):",
          "    await asyncio.sleep(0.01)",
          "    return x * 2",
          "async def produce(queue):",
          "    for i in range(3):",
          "        await queue.put(i)",
          "    await queue.put(None)",
          "async def consume(queue):",
          "    while (item := await queue.get()) is not None:",
          "        print('got', item)",
          "async def main():",
          "    print(await asyncio.gather(double(1), double(2)))",
          "    queue = asyncio.Queue()",
          "    await asyncio.gather(produce(queue), consume(queue))",
          "asyncio.run(main())",
        ].join("\n"),
        "[2, 4]\ngot 0\ngot 1\ngot 2\n",
      );
      expect(result.status).toBe("ok");
      expect(result.allPassed).toBe(true);
    });

    it("runs a ThreadPoolExecutor and threads with a lock", async () => {
      const result = await cases(
        [
          "import threading",
          "from concurrent.futures import ThreadPoolExecutor",
          "with ThreadPoolExecutor(max_workers=4) as pool:",
          "    print(list(pool.map(lambda x: x * x, range(5))))",
          "total = 0",
          "lock = threading.Lock()",
          "def add():",
          "    global total",
          "    for _ in range(1000):",
          "        with lock:",
          "            total += 1",
          "workers = [threading.Thread(target=add) for _ in range(4)]",
          "for w in workers:",
          "    w.start()",
          "for w in workers:",
          "    w.join()",
          "print(total)",
        ].join("\n"),
        "[0, 1, 4, 9, 16]\n4000\n",
      );
      expect(result.status).toBe("ok");
      expect(result.allPassed).toBe(true);
    });

    it("waits for threads the program did not join, as Python does at exit", async () => {
      const result = await cases(
        [
          "import threading, time",
          "from concurrent.futures import ThreadPoolExecutor",
          "def late():",
          "    time.sleep(0.05)",
          "    print('late')",
          "threading.Thread(target=late).start()",
          // A pool never shut down: its idle workers must not hang the run.
          "pool = ThreadPoolExecutor(max_workers=2)",
          "print(pool.submit(pow, 2, 5).result())",
          "print('main')",
        ].join("\n"),
        "32\nmain\nlate\n",
      );
      expect(result.status).toBe("ok");
      expect(result.allPassed).toBe(true);
    });

    it("waits for threads started by other threads", async () => {
      const result = await cases(
        [
          "import threading, time",
          "def inner():",
          "    time.sleep(0.05)",
          "    print('inner')",
          "def outer():",
          "    time.sleep(0.02)",
          "    threading.Thread(target=inner).start()",
          "threading.Thread(target=outer).start()",
          "print('main')",
        ].join("\n"),
        "main\ninner\n",
      );
      expect(result.status).toBe("ok");
      expect(result.allPassed).toBe(true);
    });

    it("raises RecursionError, not a crash, on deep C-level recursion in a thread", async () => {
      const result = await cases(
        [
          "import threading",
          "def deep():",
          "    nested = []",
          "    for _ in range(100_000):",
          "        nested = [nested]",
          "    try:",
          "        repr(nested)",
          "    except RecursionError:",
          "        print('too deep')",
          "t = threading.Thread(target=deep)",
          "t.start()",
          "t.join()",
        ].join("\n"),
        "too deep\n",
      );
      expect(result.status).toBe("ok");
      expect(result.allPassed).toBe(true);
    });

    it("runs a new pool in every case of the same run", async () => {
      const code =
        "from concurrent.futures import ThreadPoolExecutor\npool = ThreadPoolExecutor()\nprint(pool.submit(len, input()).result())";
      const result = await getRunner().run({
        code,
        cases: [
          { name: "first", stdin: "abc\n", stdout: "3\n" },
          { name: "second", stdin: "abcd\n", stdout: "4\n" },
        ],
      });
      expect(result.status).toBe("ok");
      expect(result.allPassed).toBe(true);
    });

    it(
      "stops a thread that never ends at the time limit",
      async () => {
        const result = await cases(
          "import threading\ndef spin():\n    while True:\n        pass\nthreading.Thread(target=spin).start()\nprint('started')",
          "started\n",
        );
        expect(result.status).toBe("timeout");
        expect(result.allPassed).toBe(false);
      },
      limit,
    );

    it(
      "stops an event loop that never ends at the time limit",
      async () => {
        const result = await cases(
          "import asyncio\nasync def main():\n    while True:\n        await asyncio.sleep(0)\nasyncio.run(main())",
          "",
        );
        expect(result.status).toBe("timeout");
        expect(result.allPassed).toBe(false);
      },
      limit,
    );
  });
}
