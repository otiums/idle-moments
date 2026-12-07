import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("uses defaults when nothing is set", () => {
    const result = loadConfig({});

    expect(result).toEqual({
      ok: true,
      value: { nodeEnv: "development", port: 8080, appVersion: "dev" },
    });
  });

  it("reads the environment", () => {
    const result = loadConfig({ NODE_ENV: "production", PORT: "3000", APP_VERSION: "abc123" });

    expect(result).toEqual({
      ok: true,
      value: { nodeEnv: "production", port: 3000, appVersion: "abc123" },
    });
  });

  it.each(["not-a-number", "0", "70000", "80.5", ""])("rejects PORT=%j", (port) => {
    const result = loadConfig({ PORT: port });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.issues).toEqual([expect.stringMatching(/^PORT: /)]);
    }
  });

  it("reports every invalid variable without echoing its value", () => {
    const result = loadConfig({ NODE_ENV: "secret-looking-value", PORT: "-1" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid-config");
      expect(result.error.issues).toHaveLength(2);
      expect(result.error.issues.join("\n")).not.toContain("secret-looking-value");
    }
  });
});
