import type { DependencyContainer } from "tsyringe";
import { ArticleRepository } from "../Articles/ArticleRepository.js";
import { ArticleRoutes } from "../Articles/ArticleRoutes.js";
import { HTTP_ROUTES } from "./httpRoutes.js";

export function registerArticlesModule(container: DependencyContainer): void {
  container.registerSingleton(ArticleRepository);
  container.register(HTTP_ROUTES, { useClass: ArticleRoutes });
}
