import { describe, expect, it } from "vitest";
import {
  AVATARS,
  avatarOf,
  initialsOf,
  isDisplayNameLength,
  isUsernameFormat,
  nameFromEmail,
  usernameBase,
  usernameCandidates,
} from "../src/index.ts";

describe("profile rules", () => {
  it("starts the avatars with the initials", () => {
    expect(AVATARS[0]).toBe("initials");
    expect(new Set(AVATARS).size).toBe(AVATARS.length);
  });

  it("reads an unknown avatar as the initials", () => {
    expect(avatarOf(null)).toBe("initials");
    expect(avatarOf("a-future-one")).toBe("initials");
    expect(avatarOf("dots")).toBe("dots");
  });

  it("measures the display name after trimming", () => {
    expect(isDisplayNameLength("  ")).toBe(false);
    expect(isDisplayNameLength(" a ")).toBe(true);
    expect(isDisplayNameLength("é".repeat(40))).toBe(true);
    expect(isDisplayNameLength("é".repeat(41))).toBe(false);
  });

  it("checks the username format", () => {
    expect(isUsernameFormat("luca_py")).toBe(true);
    expect(isUsernameFormat("lu")).toBe(false);
    expect(isUsernameFormat("luca py")).toBe(false);
    expect(isUsernameFormat("luca-py")).toBe(false);
    expect(isUsernameFormat("lùca")).toBe(false);
  });

  it("makes a name and a username from an address", () => {
    expect(nameFromEmail("luca.rossi@x.it")).toBe("Luca");
    expect(nameFromEmail("@x.it")).toBe("");
    expect(usernameBase("luca.rossi@x.it")).toBe("luca_rossi");
    expect(usernameBase("jo@x.it")).toBe("jouser");
    expect(usernameBase("a@x.it")).toBe("auser");
    expect(usernameBase("+@x.it")).toBe("user");
    expect(isUsernameFormat(usernameBase("x".repeat(40)))).toBe(true);
  });

  it("proposes names that fit the rules", () => {
    expect(usernameCandidates("luca", 4)).toEqual(["luca_py", "luca2", "luca_py2", "luca3"]);
    for (const name of usernameCandidates("a".repeat(20))) expect(isUsernameFormat(name)).toBe(true);
  });

  it("draws the initials of the first two words", () => {
    expect(initialsOf("luca rossi bianchi")).toBe("LR");
    expect(initialsOf("Luca")).toBe("L");
    expect(initialsOf("")).toBe("?");
  });
});
