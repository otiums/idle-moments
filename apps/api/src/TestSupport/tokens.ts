import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";

// A key pair made for this test run stands in for Auth0's signing keys.
export const TEST_AUTH0_DOMAIN = "test.auth0.local";
export const TEST_AUTH0_AUDIENCE = "https://test.example/api";

const KEY_ID = "test-key";
const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });

/** The keys the test server trusts. */
export const testJwks = createLocalJWKSet({
  keys: [{ ...(await exportJWK(publicKey)), kid: KEY_ID, alg: "RS256", use: "sig" }],
});

export interface TokenOptions {
  readonly sub?: string | undefined;
  readonly permissions?: readonly unknown[];
  readonly issuer?: string;
  readonly audience?: string;
  /** For example "5m"; a past date makes an expired token. */
  readonly expiresAt?: string | Date;
  /** Another private key, to forge a token the server must reject. */
  readonly signingKey?: CryptoKey;
}

/** An access token shaped like Auth0's, signed with the test key. */
export async function signToken(options: TokenOptions = {}): Promise<string> {
  const token = new SignJWT({ permissions: options.permissions ?? [] })
    .setProtectedHeader({ alg: "RS256", kid: KEY_ID, typ: "JWT" })
    .setIssuer(options.issuer ?? `https://${TEST_AUTH0_DOMAIN}/`)
    .setAudience(options.audience ?? TEST_AUTH0_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresAt ?? "5m");
  if (!("sub" in options) || options.sub !== undefined) {
    token.setSubject(options.sub ?? "auth0|editor");
  }
  return token.sign(options.signingKey ?? privateKey);
}

export async function otherPrivateKey(): Promise<CryptoKey> {
  return (await generateKeyPair("RS256")).privateKey;
}
