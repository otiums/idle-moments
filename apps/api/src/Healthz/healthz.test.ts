import { HealthzResponseSchema } from "@idle-moments/shared";
import { afterEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "../TestSupport/testServer.js";

describe("GET /healthz", () => {
  let server: TestServer | undefined;

  afterEach(async () => {
    await server?.close();
  });

  it("answers ok with the running version", async () => {
    server = await startTestServer({ appVersion: "abc123" });

    const response = await fetch(`${server.baseUrl}/healthz`);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(HealthzResponseSchema.parse(await response.json())).toEqual({
      status: "ok",
      version: "abc123",
    });
  });
});
