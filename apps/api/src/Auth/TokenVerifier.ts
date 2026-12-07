import { err, isPermission, ok, type Result } from "@idle-moments/shared";
import { errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { inject, injectable, type InjectionToken } from "tsyringe";
import { CONFIG, type Config } from "../Config/config.js";
import type { Principal } from "./principal.js";

/** The keys that sign access tokens: Auth0's JWKS in production, local keys in tests. */
export const JWKS: InjectionToken<JWTVerifyGetKey> = Symbol("Jwks");

export interface TokenError {
  readonly kind: "invalid-token";
  readonly reason: string;
}

@injectable()
export class TokenVerifier {
  constructor(
    @inject(CONFIG) private readonly config: Config,
    @inject(JWKS) private readonly jwks: JWTVerifyGetKey,
  ) {}

  /** Checks the signature, issuer, audience and expiry of an Auth0 access token. */
  async verify(token: string): Promise<Result<Principal, TokenError>> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(token, this.jwks, {
        issuer: `https://${this.config.auth0Domain}/`,
        audience: this.config.auth0Audience,
        algorithms: ["RS256"],
      }));
    } catch (error) {
      // Failing to fetch Auth0's keys says nothing about the token: let it be a 500.
      if (error instanceof errors.JWKSTimeout || error instanceof errors.JWKSInvalid) {
        throw error;
      }
      if (error instanceof errors.JOSEError) {
        return err({ kind: "invalid-token", reason: error.code });
      }
      throw error;
    }

    if (typeof payload.sub !== "string" || payload.sub === "") {
      return err({ kind: "invalid-token", reason: "ERR_MISSING_SUB" });
    }
    // Unknown permissions are ignored rather than trusted.
    const claimed: unknown[] = Array.isArray(payload.permissions) ? payload.permissions : [];
    return ok({ sub: payload.sub, permissions: new Set(claimed.filter(isPermission)) });
  }
}
