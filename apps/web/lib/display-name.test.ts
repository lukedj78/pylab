import { describe, expect, it } from "vitest";
import { displayName } from "./display-name.ts";

describe("displayName", () => {
  it("uses the name when there is one", () => {
    expect(displayName({ name: "  Ada Lovelace ", email: "x@y.it" })).toBe("Ada Lovelace");
  });

  it("falls back to the first word of the email", () => {
    expect(displayName({ name: "", email: "luca.rossi@example.com" })).toBe("Luca");
    expect(displayName({ name: " ", email: "ada_l@example.com" })).toBe("Ada");
  });

  it("is empty only when nothing usable is left", () => {
    expect(displayName({ name: "", email: "+@example.com" })).toBe("");
  });
});
