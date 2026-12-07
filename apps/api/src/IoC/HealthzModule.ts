import type { DependencyContainer } from "tsyringe";
import { HealthzRoutes } from "../Healthz/HealthzRoutes.js";
import { HTTP_ROUTES } from "./httpRoutes.js";

export function registerHealthzModule(container: DependencyContainer): void {
  container.register(HTTP_ROUTES, { useClass: HealthzRoutes });
}
