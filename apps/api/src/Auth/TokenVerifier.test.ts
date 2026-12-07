import { beforeEach, describe, expect, it } from "vitest";
import { testConfig } from "../TestSupport/testServer.js";
import { otherPrivateKey, signToken, testJwks } from "../TestSupport/tokens.js";
import { TokenVerifier } from "./TokenVerifier.js";

describe("TokenVerifier", () => {
  let verifier: TokenVerifier;

  beforeEach(() => {
    verifier = new TokenVerifier(testConfig, testJwks);
  });

  it("returns the user and the known permissions of a valid token", async () => {
    const token = await signToken({
      sub: "auth0|abc",
      permissions: ["articles:read", "articles:write", "articles:delete", 42],
    });

    const result = await verifier.verify(token);

    expect(result).toEqual({
      ok: true,
      value: { sub: "auth0|abc", permissions: new Set(["articles:read", "articles:write"]) },
    });
  });

  it("treats a token without permissions as allowing nothing", async () => {
    const result = await verifier.verify(await signToken({ permissions: [] }));

    expect(result.ok && result.value.permissions.size).toBe(0);
  });

  it.each([
    ["another audience", { audience: "https://elsewhere.example/api" }],
    ["another issuer", { issuer: "https://evil.auth0.com/" }],
    ["an expiry in the past", { expiresAt: new Date("2020-01-01") }],
    ["no subject", { sub: undefined }],
  ])("rejects a token with %s", async (_case, options) => {
    const result = await verifier.verify(await signToken(options));

    expect(result).toMatchObject({ ok: false, error: { kind: "invalid-token" } });
  });

  it("rejects a token signed with another key", async () => {
    const token = await signToken({ signingKey: await otherPrivateKey() });

    expect(await verifier.verify(token)).toMatchObject({ ok: false });
  });

  it("rejects an unsigned token", async () => {
    const [header, payload] = (await signToken()).split(".");
    const unsigned = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${payload ?? ""}.`;

    expect(header).toBeDefined();
    expect(await verifier.verify(unsigned)).toMatchObject({ ok: false });
  });

  it("rejects something that is not a token", async () => {
    expect(await verifier.verify("not-a-token")).toMatchObject({ ok: false });
  });
});
