import type { DependencyContainer } from "tsyringe";
import type { Config } from "../Config/config.js";
import { createPool, DB_POOL } from "../DB/pool.js";

export function registerDbModule(container: DependencyContainer, config: Config): void {
  container.register(DB_POOL, { useValue: createPool(config.databaseUrl) });
}
