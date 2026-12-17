import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ headers: new Headers() }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => mocks.headers }));

import { inviteLink } from "./invite-link";

afterEach(() => {
  vi.unstubAllEnvs();
  mocks.headers = new Headers();
});

describe("the invite link to copy (#27)", () => {
  it("uses the configured public address, without a trailing slash", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://pylab.example/");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://other.example");
    expect(await inviteLink("it", "abc123")).toBe("https://pylab.example/it/invite/abc123");
    vi.stubEnv("BETTER_AUTH_URL", undefined);
    expect(await inviteLink("en", "abc123")).toBe("https://other.example/en/invite/abc123");
  });

  it("falls back to the request's own host and protocol", async () => {
    vi.stubEnv("BETTER_AUTH_URL", undefined);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", undefined);
    mocks.headers = new Headers({ "x-forwarded-host": "preview.example", "x-forwarded-proto": "https" });
    expect(await inviteLink("it", "c")).toBe("https://preview.example/it/invite/c");
    mocks.headers = new Headers({ host: "localhost:3100" });
    expect(await inviteLink("en", "c")).toBe("http://localhost:3100/en/invite/c");
    mocks.headers = new Headers({ host: "pylab.example" });
    expect(await inviteLink("en", "c")).toBe("https://pylab.example/en/invite/c");
    mocks.headers = new Headers();
    expect(await inviteLink("en", "c")).toBe("http://localhost:3000/en/invite/c");
  });
});
