import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

import { createEmailSender } from "../lib/email";

const email = { to: "ada@example.com", subject: "Your code", text: "123456", html: "<p>123456</p>" };
const env = (extra: Record<string, unknown> = {}) => ({ NODE_ENV: "development", ...extra }) as never;

beforeEach(() => {
  send.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("createEmailSender", () => {
  it("prints the email and writes it to the outbox when no provider is set up (the e2e tests read the code there)", async () => {
    const outbox = join(await mkdtemp(join(tmpdir(), "pylab-email-")), "outbox.jsonl");
    await createEmailSender(env({ EMAIL_OUTBOX_FILE: outbox }))(email);
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("[email] to ada@example.com: Your code"));
    expect((await readFile(outbox, "utf8")).trim()).toBe(
      JSON.stringify({ to: email.to, subject: email.subject, text: email.text }),
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("prints it without an outbox file too", async () => {
    await createEmailSender(env())(email);
    expect(console.info).toHaveBeenCalledTimes(1);
  });

  it("refuses to run unconfigured in production", async () => {
    await expect(createEmailSender(env({ NODE_ENV: "production" }))(email)).rejects.toThrow(/not configured/);
  });

  it("sends through Resend to the real address in production, with the list headers", async () => {
    send.mockResolvedValue({ error: null });
    const headers = { "List-Unsubscribe": "<https://example.com/u>" };
    await createEmailSender(
      env({ NODE_ENV: "production", RESEND_API_KEY: "key", EMAIL_FROM: "PyLab <hi@example.com>" }),
    )({
      ...email,
      headers,
    });
    expect(send).toHaveBeenCalledWith({
      from: "PyLab <hi@example.com>",
      to: "ada@example.com",
      subject: "Your code",
      text: "123456",
      html: "<p>123456</p>",
      headers,
    });
  });

  it("sends to RESEND_DEV_TO outside production, never to the real address", async () => {
    send.mockResolvedValue({ error: null });
    await createEmailSender(
      env({ RESEND_API_KEY: "key", EMAIL_FROM: "hi@example.com", RESEND_DEV_TO: "me@example.com" }),
    )(email);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "me@example.com" }));
    expect(send.mock.calls[0]?.[0]).not.toHaveProperty("headers");
  });

  it("fails when Resend refuses the email", async () => {
    send.mockResolvedValue({ error: { message: "domain not verified" } });
    await expect(
      createEmailSender(env({ NODE_ENV: "production", RESEND_API_KEY: "key", EMAIL_FROM: "hi@example.com" }))(email),
    ).rejects.toThrow();
  });
});
