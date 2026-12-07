import type { DependencyContainer } from "tsyringe";
import type { Config } from "../Config/config.js";
import { registerConfigModule } from "./ConfigModule.js";
import { registerHealthzModule } from "./HealthzModule.js";

/** Wires every feature module into the container. The only place that knows them all. */
export function registerAllModules(container: DependencyContainer, config: Config): void {
  registerConfigModule(container, config);
  registerHealthzModule(container);
}
