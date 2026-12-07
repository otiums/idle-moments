import type { DependencyContainer } from "tsyringe";
import { CatalogRepository } from "../Catalog/CatalogRepository.js";
import { CatalogRoutes } from "../Catalog/CatalogRoutes.js";
import { FETCH, SpotifyOEmbed } from "../Catalog/SpotifyOEmbed.js";
import { HTTP_ROUTES } from "./httpRoutes.js";

export function registerCatalogModule(container: DependencyContainer): void {
  container.register(FETCH, { useValue: globalThis.fetch.bind(globalThis) });
  container.registerSingleton(SpotifyOEmbed);
  container.registerSingleton(CatalogRepository);
  container.register(HTTP_ROUTES, { useClass: CatalogRoutes });
}
