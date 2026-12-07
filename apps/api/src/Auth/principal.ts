import type { Permission } from "@idle-moments/shared";
import type { Response } from "express";

/** Who made the request, from a verified access token. */
export interface Principal {
  /** The user ID: always the token's `sub`, never read from the URL or the body. */
  readonly sub: string;
  readonly permissions: ReadonlySet<Permission>;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- how Express types are extended
  namespace Express {
    interface Locals {
      principal?: Principal;
    }
  }
}

/** The principal that requireAuth put on the response. */
export function principalOf(response: Response): Principal {
  const { principal } = response.locals;
  if (principal === undefined) {
    throw new Error("principalOf called on a route without requireAuth");
  }
  return principal;
}
