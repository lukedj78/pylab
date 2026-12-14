import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/client.ts";
import { INVITE_CODE_LENGTH, normalizeInviteCode, signupRepository } from "../src/repositories/signup.ts";
import { testDatabase, USER_A } from "./db.ts";

let db: Db;
beforeEach(async () => {
  db = (await testDatabase()).db;
});

const later = (ms = 60_000) => new Date(Date.now() + ms);

describe("invites", () => {
  it("makes a code that is long, readable and different each time", async () => {
    const a = await signupRepository.createInvite(db, { createdBy: USER_A, note: " For Ada ", expiresAt: later() });
    const b = await signupRepository.createInvite(db, { createdBy: USER_A, expiresAt: later() });
    expect(a.code).toMatch(new RegExp(`^[A-HJKMNP-Z2-9]{${INVITE_CODE_LENGTH}}$`));
    expect(a.code).not.toBe(b.code);
    const list = await signupRepository.invites(db);
    expect(list.find((i) => i.id === a.id)).toMatchObject({ note: "For Ada", status: "active" });
  });

  it("works once: the address it was used for may sign up", async () => {
    const { code } = await signupRepository.createInvite(db, { createdBy: USER_A, expiresAt: later() });
    expect(
      await signupRepository.claimInvite(db, ` ${code.toLowerCase().slice(0, 5)}-${code.slice(5)} `, "Bo@Example.com"),
    ).toBe("claimed");
    expect(await signupRepository.isAllowed(db, "bo@example.com")).toBe(true);
    expect(await signupRepository.claimInvite(db, code, "cy@example.com")).toBe("invalid");
    expect(await signupRepository.isAllowed(db, "cy@example.com")).toBe(false);
    const [row] = await signupRepository.invites(db);
    expect(row).toMatchObject({ status: "used", usedByEmail: "bo@example.com" });
  });

  it("does not work when expired, revoked or wrong; revoking a used one does nothing", async () => {
    const expired = await signupRepository.createInvite(db, { createdBy: null, expiresAt: later(-1000) });
    const revoked = await signupRepository.createInvite(db, { createdBy: null, expiresAt: later() });
    const used = await signupRepository.createInvite(db, { createdBy: null, expiresAt: later() });
    expect(await signupRepository.revokeInvite(db, revoked.id)).toBe(true);
    expect(await signupRepository.revokeInvite(db, revoked.id)).toBe(false);
    await signupRepository.claimInvite(db, used.code, "x@example.com");
    expect(await signupRepository.revokeInvite(db, used.id)).toBe(false);
    for (const code of [expired.code, revoked.code, "NOTACODE22"]) {
      expect(await signupRepository.claimInvite(db, code, "y@example.com")).toBe("invalid");
    }
    const status = Object.fromEntries((await signupRepository.invites(db)).map((i) => [i.id, i.status]));
    expect(status).toMatchObject({ [expired.id]: "expired", [revoked.id]: "revoked", [used.id]: "used" });
    expect(await signupRepository.isAllowed(db, "y@example.com")).toBe(false);
  });

  it("normalizes a pasted code", () => {
    expect(normalizeInviteCode(" k7m2-q9xa ab ")).toBe("K7M2Q9XAAB");
  });

  it("tells the invite page the state of a link and the first name of who sent it", async () => {
    const live = await signupRepository.createInvite(db, { createdBy: USER_A, expiresAt: later() });
    const expired = await signupRepository.createInvite(db, { createdBy: null, expiresAt: later(-1000) });
    expect(await signupRepository.findInvite(db, live.code.toLowerCase())).toEqual({
      status: "active",
      inviterName: "Anna",
    });
    expect(await signupRepository.findInvite(db, expired.code)).toEqual({ status: "expired", inviterName: null });
    await signupRepository.claimInvite(db, live.code, "z@example.com");
    expect(await signupRepository.findInvite(db, live.code)).toMatchObject({ status: "used" });
    expect(await signupRepository.findInvite(db, "NOTACODE22")).toBeNull();
    expect(await signupRepository.findInvite(db, "short")).toBeNull();
  });
});
