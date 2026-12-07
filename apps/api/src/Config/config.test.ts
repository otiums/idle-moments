import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const required = {
  DATABASE_URL: "postgresql://app:secret@localhost:5432/idle_moments",
  AUTH0_DOMAIN: "otiums.eu.auth0.com",
  AUTH0_AUDIENCE: "https://idle-moments.otiums.io/api",
};

const requiredConfig = {
  databaseUrl: required.DATABASE_URL,
  auth0Domain: required.AUTH0_DOMAIN,
  auth0Audience: required.AUTH0_AUDIENCE,
};

describe("loadConfig", () => {
  it("uses defaults for everything but the database and Auth0", () => {
    const result = loadConfig(required);

    expect(result).toEqual({
      ok: true,
      value: { nodeEnv: "development", port: 8080, appVersion: "dev", ...requiredConfig },
    });
  });

  it("reads the environment", () => {
    const result = loadConfig({
      ...required,
      NODE_ENV: "production",
      PORT: "3000",
      APP_VERSION: "abc123",
    });

    expect(result).toEqual({
      ok: true,
      value: { nodeEnv: "production", port: 3000, appVersion: "abc123", ...requiredConfig },
    });
  });

  it.each(["not-a-number", "0", "70000", "80.5", ""])("rejects PORT=%j", (port) => {
    const result = loadConfig({ ...required, PORT: port });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.issues).toEqual([expect.stringMatching(/^PORT: /)]);
    }
  });

  it.each([
    ["DATABASE_URL", undefined],
    ["DATABASE_URL", "localhost:5432"],
    ["DATABASE_URL", "mysql://app:secret@localhost/idle_moments"],
    ["AUTH0_DOMAIN", undefined],
    ["AUTH0_DOMAIN", "https://otiums.eu.auth0.com/"],
    ["AUTH0_DOMAIN", "localhost"],
    ["AUTH0_AUDIENCE", undefined],
    ["AUTH0_AUDIENCE", "idle-moments"],
  ])("rejects %s=%j", (name, value) => {
    const result = loadConfig({ ...required, [name]: value });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.issues).toEqual([expect.stringMatching(new RegExp(`^${name}: `))]);
    }
  });

  it("reports every invalid variable without echoing its value", () => {
    const result = loadConfig({
      ...required,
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
