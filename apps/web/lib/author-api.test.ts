import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authenticateAuthorKey: vi.fn() }));

vi.mock("server-only", () => ({}));
// The real error classes, so `instanceof` in the route helper sees the same ones; only the key lookup is faked.
vi.mock("@pylab/services", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  authenticateAuthorKey: mocks.authenticateAuthorKey,
}));

import { DraftNotFoundError, DraftNotReadyError, InvalidDraftError, NotAllowedError } from "@pylab/services";
import { entriesOf, jsonBody, withAuthorKey } from "./author-api";

const key = { kind: "key", keyId: "k1", name: "Claude" } as const;
const request = (init: { token?: string; body?: string } = {}) =>
  new Request("https://pylab.test/api/author/drafts", {
    method: "POST",
    headers: init.token === undefined ? {} : { authorization: init.token },
    ...(init.body === undefined ? {} : { body: init.body }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authenticateAuthorKey.mockResolvedValue(key);
});

describe("the author API's key (#8)", () => {
  it("refuses a request without a valid bearer key, and runs nothing", async () => {
    mocks.authenticateAuthorKey.mockResolvedValue(null);
    const handle = vi.fn();
    for (const token of [undefined, "Basic abc", "Bearer nope"]) {
      const response = await withAuthorKey(request({ token }), handle);
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
      expect(await response.json()).toEqual({ error: "unauthorized" });
    }
    expect(mocks.authenticateAuthorKey).toHaveBeenNthCalledWith(1, null);
    expect(mocks.authenticateAuthorKey).toHaveBeenNthCalledWith(2, null);
    expect(mocks.authenticateAuthorKey).toHaveBeenNthCalledWith(3, "nope");
    expect(handle).not.toHaveBeenCalled();
  });

  it("hands the key to the route and answers with what it answers", async () => {
    const handle = vi.fn(async () => Response.json({ ok: true }, { status: 201 }));
    const response = await withAuthorKey(request({ token: "Bearer  pyl_author_x " }), handle);
    expect(mocks.authenticateAuthorKey).toHaveBeenCalledWith("pyl_author_x");
    expect(handle).toHaveBeenCalledWith(key);
    expect(response.status).toBe(201);
  });

  it("turns each known error into a code, never into content", async () => {
    const cases: [Error, number, unknown][] = [
      [
        new InvalidDraftError(["entries[0].id: required"]),
        422,
        { error: "invalid", problems: ["entries[0].id: required"] },
      ],
      [new DraftNotFoundError("ex-1"), 404, { error: "not_found" }],
      [new DraftNotReadyError("ex-1", "unchecked"), 409, { error: "not_ready", reason: "unchecked" }],
      [new NotAllowedError(), 403, { error: "forbidden" }],
    ];
    for (const [error, status, body] of cases) {
      const response = await withAuthorKey(request({ token: "Bearer t" }), async () => {
        throw error;
      });
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual(body);
    }
  });

  it("answers 500 to anything else and logs only the error's name", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await withAuthorKey(request({ token: "Bearer t" }), async () => {
      throw new TypeError("a secret detail");
    });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
    expect(log).toHaveBeenCalledWith("[api/author] failed", "TypeError");
    log.mockRestore();
  });
});

describe("the author API's body", () => {
  it("reads a JSON object", async () => {
    expect(await jsonBody(request({ body: '{"entries":[]}' }))).toEqual({ entries: [] });
  });

  it("refuses a body that is too large, not JSON, or not an object", async () => {
    const problems = async (body: string) =>
      jsonBody(request({ body })).then(
        () => null,
        (error: unknown) => (error instanceof InvalidDraftError ? error.problems : error),
      );
    expect(await problems("x".repeat(512 * 1024 + 1))).toEqual(["the request is too large"]);
    expect(await problems("{nope")).toEqual(["the body is not JSON"]);
    expect(await problems("[1, 2]")).toEqual(["the body is not a JSON object"]);
    expect(await problems("null")).toEqual(["the body is not a JSON object"]);
  });

  it("takes the entries as { id, version } and nothing else", () => {
    expect(entriesOf({ entries: [{ id: "ex-1", version: 2, extra: "dropped" }] })).toEqual([
      { id: "ex-1", version: 2 },
    ]);
    for (const entries of [
      undefined,
      "ex-1",
      [{ id: "ex-1" }],
      [{ id: 1, version: 1 }],
      [{ id: "ex-1", version: 1.5 }],
      [null],
    ]) {
      expect(() => entriesOf({ entries })).toThrow(InvalidDraftError);
    }
  });
});
