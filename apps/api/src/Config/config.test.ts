import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const DATABASE_URL = "postgresql://app:secret@localhost:5432/idle_moments";

describe("loadConfig", () => {
  it("uses defaults for everything but the database", () => {
    const result = loadConfig({ DATABASE_URL });

    expect(result).toEqual({
      ok: true,
      value: { nodeEnv: "development", port: 8080, appVersion: "dev", databaseUrl: DATABASE_URL },
    });
  });

  it("reads the environment", () => {
    const result = loadConfig({
      NODE_ENV: "production",
      PORT: "3000",
      APP_VERSION: "abc123",
      DATABASE_URL,
    });

    expect(result).toEqual({
      ok: true,
      value: { nodeEnv: "production", port: 3000, appVersion: "abc123", databaseUrl: DATABASE_URL },
    });
  });

  it.each(["not-a-number", "0", "70000", "80.5", ""])("rejects PORT=%j", (port) => {
    const result = loadConfig({ PORT: port, DATABASE_URL });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.issues).toEqual([expect.stringMatching(/^PORT: /)]);
    }
  });

  it.each([undefined, "", "localhost:5432", "mysql://app:secret@localhost/idle_moments"])(
    "rejects DATABASE_URL=%j",
    (databaseUrl) => {
      const result = loadConfig({ DATABASE_URL: databaseUrl });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.issues).toEqual([expect.stringMatching(/^DATABASE_URL: /)]);
      }
    },
  );

  it("reports every invalid variable without echoing its value", () => {
    const result = loadConfig({
      NODE_ENV: "secret-looking-value",
      PORT: "-1",
      DATABASE_URL: "mysql://user:hunter2@host/db",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid-config");
      expect(result.error.issues).toHaveLength(3);
      const report = result.error.issues.join("\n");
      expect(report).not.toContain("secret-looking-value");
      expect(report).not.toContain("hunter2");
    }
  });
});
