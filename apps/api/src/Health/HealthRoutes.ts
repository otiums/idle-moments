import type { HealthResponse } from "@idle-moments/shared";
import type { Router } from "express";
import { inject, injectable } from "tsyringe";
import { CONFIG, type Config } from "../Config/config.js";
import type { HttpRoutes } from "../IoC/httpRoutes.js";

@injectable()
export class HealthRoutes implements HttpRoutes {
  constructor(@inject(CONFIG) private readonly config: Config) {}

  register(router: Router): void {
    // Not /healthz: Google reserves some paths ending in "z" on Cloud Run's
    // run.app URLs and answers them itself, so they never reach the container.
    router.get("/health", (_request, response) => {
      const body: HealthResponse = { status: "ok", version: this.config.appVersion };
      response.set("Cache-Control", "no-store").json(body);
    });
  }
}
