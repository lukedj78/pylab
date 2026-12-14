import { describe, expect, it } from "vitest";
import { verifiedSsl } from "../src/ssl.ts";

describe("verifiedSsl", () => {
  it("asks for verify-full where a Neon URL says require, wherever the parameter sits", () => {
    expect(verifiedSsl("postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require")).toBe(
      "postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full",
    );
    expect(verifiedSsl("postgresql://u:p@h/db?sslmode=require&channel_binding=require")).toBe(
      "postgresql://u:p@h/db?sslmode=verify-full&channel_binding=require",
    );
    expect(verifiedSsl("postgresql://u:p@h/db?channel_binding=require&sslmode=require")).toBe(
      "postgresql://u:p@h/db?channel_binding=require&sslmode=verify-full",
    );
  });

  it("leaves other modes, URLs without sslmode and other parameters alone", () => {
    for (const url of [
      "postgresql://u:p@h/db?sslmode=verify-full",
      "postgresql://u:p@h/db?sslmode=disable",
      "postgres://postgres@127.0.0.1:54329/postgres",
      "postgresql://u:p@h/db?channel_binding=require",
      "postgresql://u:p@h/db?sslmode=requirex",
    ]) {
      expect(verifiedSsl(url)).toBe(url);
    }
  });
});
