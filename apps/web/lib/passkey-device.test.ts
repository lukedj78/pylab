import { describe, expect, it } from "vitest";
import { deviceName } from "./passkey-device";

describe("deviceName", () => {
  it("names the common devices", () => {
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15")).toBe("iPhone");
    expect(deviceName("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)")).toBe("iPad");
    expect(deviceName("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140")).toBe("Android");
    expect(deviceName("Mozilla/5.0 (X11; CrOS x86_64 16000.0.0) Chrome/140")).toBe("Chromebook");
    expect(deviceName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605")).toBe("Mac");
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140")).toBe("Windows");
    expect(deviceName("Mozilla/5.0 (X11; Linux x86_64) Firefox/140")).toBe("Linux");
  });

  it("says nothing when it cannot tell", () => {
    expect(deviceName("curl/8.0")).toBeNull();
  });
});
