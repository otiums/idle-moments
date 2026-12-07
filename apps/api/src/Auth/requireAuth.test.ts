import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { ErrorResponseSchema, MeResponseSchema } from "@idle-moments/shared";
import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { startTestServer, testConfig, type TestServer } from "../TestSupport/testServer.js";
import { signToken, testJwks } from "../TestSupport/tokens.js";
import { principalOf } from "./principal.js";
import { requireAuth } from "./requireAuth.js";
import { TokenVerifier } from "./TokenVerifier.js";

describe("GET /v1/me", () => {
  let server: TestServer | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  const getMe = async (authorization?: string) => {
    server ??= await startTestServer();
    return fetch(`${server.baseUrl}/v1/me`, {
      headers: authorization === undefined ? {} : { authorization },
    });
  };

  it("asks for a token when there is none", async () => {
    const response = await getMe();

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
    expect(ErrorResponseSchema.parse(await response.json()).error.code).toBe("unauthorized");
  });

  it.each(["Basic dXNlcjpwYXNz", "Bearer", "Bearer two parts"])(
    "asks for a token when the header is %j",
    async (authorization) => {
      expect((await getMe(authorization)).status).toBe(401);
    },
  );

  it("rejects an invalid token", async () => {
    const response = await getMe(`Bearer ${await signToken({ audience: "https://elsewhere" })}`);

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe('Bearer error="invalid_token"');
    expect(ErrorResponseSchema.parse(await response.json()).error.code).toBe("invalid_token");
  });

  it("tells the user who they are and what they may do", async () => {
    const token = await signToken({
      sub: "auth0|owner",
      permissions: ["articles:write", "admin", "articles:read"],
    });

    const response = await getMe(`Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(MeResponseSchema.parse(await response.json())).toEqual({
      sub: "auth0|owner",
      permissions: ["admin", "articles:read", "articles:write"],
    });
  });
});

describe("requireAuth with a permission", () => {
  let close: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await close?.();
  });

  async function adminOnlyRoute(): Promise<string> {
    const app = express();
    const verifier = new TokenVerifier(testConfig, testJwks);
    app.get("/admin", requireAuth(verifier, "admin"), (_request, response) => {
      response.json({ sub: principalOf(response).sub });
    });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    close = () =>
      new Promise((resolve) =>
        server.close(() => {
          resolve();
        }),
      );
    return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/admin`;
  }

  it("forbids a valid token without the permission", async () => {
    const url = await adminOnlyRoute();
    const token = await signToken({ permissions: ["articles:read", "articles:write"] });

    const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });

    expect(response.status).toBe(403);
    expect(ErrorResponseSchema.parse(await response.json()).error).toEqual({
      code: "forbidden",
      message: "The admin permission is required",
    });
  });

  it("lets a token with the permission through, with its user", async () => {
    const url = await adminOnlyRoute();
    const token = await signToken({ sub: "auth0|owner", permissions: ["admin"] });

    const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sub: "auth0|owner" });
  });
});
