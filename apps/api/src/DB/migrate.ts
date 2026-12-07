// Entry point of the idle-moments-migrate Cloud Run job, and of
// `pnpm --filter @idle-moments/api migrate` locally.
import pg from "pg";
import { z } from "zod";
import { PostgresUrlSchema } from "../Config/config.js";
import { log } from "../log.js";
import { appRoleFromUrl, grantAppRole, migrate } from "./migrations.js";

const EnvSchema = z.object({
  /** The role that owns the database and changes its schema. */
  MIGRATOR_DATABASE_URL: PostgresUrlSchema,
  /** The API's own connection string: its role and password come from here. */
  APP_DATABASE_URL: PostgresUrlSchema,
});

async function main(): Promise<number> {
  const env = EnvSchema.safeParse(process.env);
  if (!env.success) {
    log("ERROR", "Invalid configuration", {
      issues: env.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    });
    return 1;
  }
  const appRole = appRoleFromUrl(env.data.APP_DATABASE_URL);
  if (!appRole.ok) {
    log("ERROR", "Invalid configuration", { issues: [`APP_DATABASE_URL: ${appRole.error}`] });
    return 1;
  }

  const client = new pg.Client({ connectionString: env.data.MIGRATOR_DATABASE_URL });
  try {
    await client.connect();
    const applied = await migrate(client);
    await grantAppRole(client, appRole.value);
    log("INFO", "Database migrated", { applied, appRole: appRole.value.name });
    return 0;
  } catch (error) {
    // Only the message: errors never carry the passwords, but objects could.
    log("ERROR", "Migration failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return 1;
  } finally {
    await client.end();
  }
}

process.exitCode = await main();
