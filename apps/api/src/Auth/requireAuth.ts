import type { ErrorResponse, Permission } from "@idle-moments/shared";
import type { RequestHandler, Response } from "express";
import type { TokenVerifier } from "./TokenVerifier.js";

/**
 * Lets a request through only with a valid access token and, when given,
 * the permission. The principal is then available through principalOf.
 */
export function requireAuth(verifier: TokenVerifier, permission?: Permission): RequestHandler {
  return async (request, response, next) => {
    const token = bearerToken(request.headers.authorization);
    if (token === undefined) {
      reject(response, 401, "unauthorized", "An access token is required", "Bearer");
      return;
    }

    const principal = await verifier.verify(token);
    if (!principal.ok) {
      reject(
        response,
        401,
        "invalid_token",
        "The access token is not valid",
        'Bearer error="invalid_token"',
      );
      return;
    }

    if (permission !== undefined && !principal.value.permissions.has(permission)) {
      reject(response, 403, "forbidden", `The ${permission} permission is required`);
      return;
    }

    response.locals.principal = principal.value;
    next();
  };
}

function bearerToken(header: string | undefined): string | undefined {
  const match = /^Bearer ([^\s]+)$/i.exec(header ?? "");
  return match?.[1];
}

function reject(
  response: Response,
  status: 401 | 403,
  code: string,
  message: string,
  challenge?: string,
): void {
  if (challenge !== undefined) {
    response.set("WWW-Authenticate", challenge);
  }
  const body: ErrorResponse = { error: { code, message } };
  response.status(status).json(body);
}
