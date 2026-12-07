import type { HealthzResponse } from "@idle-moments/shared";
import type { Router } from "express";
import { inject, injectable } from "tsyringe";
import { CONFIG, type Config } from "../Config/config.js";
import type { HttpRoutes } from "../IoC/httpRoutes.js";

@injectable()
export class HealthzRoutes implements HttpRoutes {
  constructor(@inject(CONFIG) private readonly config: Config) {}

  register(router: Router): void {
    router.get("/healthz", (_request, response) => {
      const body: HealthzResponse = { status: "ok", version: this.config.appVersion };
      response.set("Cache-Control", "no-store").json(body);
    });
  }
}
