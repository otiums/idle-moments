import type { DependencyContainer } from "tsyringe";
import type { Config } from "../Config/config.js";
import { registerArticlesModule } from "./ArticlesModule.js";
import { registerAuthModule } from "./AuthModule.js";
import { registerCatalogModule } from "./CatalogModule.js";
import { registerConfigModule } from "./ConfigModule.js";
import { registerDbModule } from "./DbModule.js";
import { registerHealthModule } from "./HealthModule.js";

/** Wires every feature module into the container. The only place that knows them all. */
export function registerAllModules(container: DependencyContainer, config: Config): void {
  registerConfigModule(container, config);
  registerDbModule(container, config);
  registerAuthModule(container, config);
  registerHealthModule(container);
  registerCatalogModule(container);
  registerArticlesModule(container);
}
