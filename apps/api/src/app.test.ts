import { ErrorResponseSchema } from "@idle-moments/shared";
import { afterEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./TestSupport/testServer.js";

describe("the application", () => {
  let server: TestServer | undefined;

  afterEach(async () => {
    await server?.close();
  });

  it("answers unknown routes with a JSON 404", async () => {
    server = await startTestServer();

    const response = await fetch(`${server.baseUrl}/no-such-route`);

    expect(response.status).toBe(404);
    expect(ErrorResponseSchema.parse(await response.json())).toEqual({
      error: { code: "not_found", message: "Route not found" },
    });
  });

  it("does not advertise Express", async () => {
    server = await startTestServer();

    const response = await fetch(`${server.baseUrl}/healthz`);

    expect(response.headers.get("x-powered-by")).toBeNull();
  });
});
