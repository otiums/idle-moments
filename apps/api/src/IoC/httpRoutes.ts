import type { Router } from "express";
import type { InjectionToken } from "tsyringe";

/** The HTTP routes of one feature. Each feature module registers its own under HTTP_ROUTES. */
export interface HttpRoutes {
  register(router: Router): void;
}

export const HTTP_ROUTES: InjectionToken<HttpRoutes> = Symbol("HttpRoutes");
