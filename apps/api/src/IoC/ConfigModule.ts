import type { DependencyContainer } from "tsyringe";
import { CONFIG, type Config } from "../Config/config.js";

export function registerConfigModule(container: DependencyContainer, config: Config): void {
  container.register(CONFIG, { useValue: config });
}
