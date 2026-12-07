import type { DependencyContainer } from "tsyringe";
import { HealthRoutes } from "../Health/HealthRoutes.js";
import { HTTP_ROUTES } from "./httpRoutes.js";

export function registerHealthModule(container: DependencyContainer): void {
  container.register(HTTP_ROUTES, { useClass: HealthRoutes });
}
