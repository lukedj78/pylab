import { describe, expect, it } from "vitest";
import { isEmail } from "../components/pylab/auth/auth-error";

describe("isEmail", () => {
  it("accepts plus-addressed emails", () => {
    expect(isEmail("name+tag@gmail.com")).toBe(true);
    expect(isEmail(" learner+user@example.com ")).toBe(true);
  });
  it("rejects what is not an email", () => {
    expect(isEmail("name@gmail")).toBe(false);
    expect(isEmail("name tag@gmail.com")).toBe(false);
  });
});
