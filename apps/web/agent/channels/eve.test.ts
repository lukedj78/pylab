import { beforeEach, describe, expect, it, vi } from "vitest";

/** The eve channel's sign-in: the app's session cookie becomes the principal, and each message counts against a cap. */
const mocks = vi.hoisted(() => ({
  authenticateLearner: vi.fn(),
  consumeTutorMessage: vi.fn(),
}));
vi.mock("@pylab/services", () => ({ ...mocks, PYLAB_AUTHENTICATOR: "pylab-session" }));
vi.mock("eve/channels/eve", () => ({ eveChannel: (config: unknown) => config }));
vi.mock("eve/channels/auth", () => ({
  localDev: () => "local-dev",
  TooManyRequestsError: class TooManyRequestsError extends Error {
    retryAfter: number;
    constructor({ retryAfter }: { retryAfter: number }) {
      super("too many requests");
      this.retryAfter = retryAfter;
    }
  },
}));

type Auth = (request: Request) => Promise<unknown>;
const channel = async () => ((await import("./eve")).default as unknown as { auth: [Auth, string] }).auth;

const post = (path: string) => new Request(`http://localhost${path}`, { method: "POST" });

beforeEach(() => vi.clearAllMocks());

describe("the eve channel", () => {
  it("also accepts the local dev server, and nothing else", async () => {
    expect((await channel())[1]).toBe("local-dev");
  });

  it("answers nobody for a request without a PyLab session", async () => {
    mocks.authenticateLearner.mockResolvedValue(null);
    const [session] = await channel();
    expect(await session(post("/eve/v1/session"))).toBeNull();
    expect(mocks.consumeTutorMessage).not.toHaveBeenCalled();
  });

  it("makes the signed-in learner the principal and counts the message they send", async () => {
    mocks.authenticateLearner.mockResolvedValue({ userId: "user-1" });
    mocks.consumeTutorMessage.mockResolvedValue({ allowed: true });
    const [session] = await channel();
    expect(await session(post("/eve/v1/session"))).toEqual({
      authenticator: "pylab-session",
      issuer: "pylab",
      principalId: "user-1",
      principalType: "user",
      attributes: {},
    });
    expect(mocks.consumeTutorMessage).toHaveBeenCalledTimes(1);
  });

  it("does not count reading a session", async () => {
    mocks.authenticateLearner.mockResolvedValue({ userId: "user-1" });
    const [session] = await channel();
    await session(new Request("http://localhost/eve/v1/session/abc", { method: "GET" }));
    expect(mocks.consumeTutorMessage).not.toHaveBeenCalled();
  });

  it("refuses with the time to wait once the day's messages are used", async () => {
    mocks.authenticateLearner.mockResolvedValue({ userId: "user-1" });
    mocks.consumeTutorMessage.mockResolvedValue({ allowed: false });
    const [session] = await channel();
    await expect(session(post("/eve/v1/session/abc"))).rejects.toMatchObject({ retryAfter: expect.any(Number) });
  });
});
