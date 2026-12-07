import pg from "pg";
import type { InjectionToken } from "tsyringe";

/** The API's connection pool, opened lazily on the first query. */
export const DB_POOL: InjectionToken<pg.Pool> = Symbol("DbPool");

export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({
    connectionString,
    // Cloud Run runs at most one instance; Neon's free compute allows far more.
    max: 5,
    idleTimeoutMillis: 30_000,
    // Neon wakes a suspended compute in about a second.
    connectionTimeoutMillis: 10_000,
  });
}
