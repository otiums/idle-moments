import type { MeResponse } from "@idle-moments/shared";
import type { Router } from "express";
import { inject, injectable } from "tsyringe";
import type { HttpRoutes } from "../IoC/httpRoutes.js";
import { principalOf } from "./principal.js";
import { requireAuth } from "./requireAuth.js";
import { TokenVerifier } from "./TokenVerifier.js";

@injectable()
export class MeRoutes implements HttpRoutes {
  constructor(@inject(TokenVerifier) private readonly verifier: TokenVerifier) {}

  register(router: Router): void {
    router.get("/v1/me", requireAuth(this.verifier), (_request, response) => {
      const principal = principalOf(response);
      const body: MeResponse = {
        sub: principal.sub,
        permissions: [...principal.permissions].sort(),
      };
      response.set("Cache-Control", "no-store").json(body);
    });
  }
}
