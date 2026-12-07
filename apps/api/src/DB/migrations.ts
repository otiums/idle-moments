import { readdir, readFile } from "node:fs/promises";
import { err, ok, type Result } from "@idle-moments/shared";
import pg from "pg";

/** SQL files named `<number>_<what>.sql`, applied in name order. */
export const MIGRATIONS_DIRECTORY = new URL("./migrations/", import.meta.url);

// Any constant shared by every runner: two runners never migrate at once.
const MIGRATION_LOCK = 2_026_120_701;

/**
 * Applies the migrations not applied yet, each in its own transaction, and
 * records them in schema_migrations. Returns the versions it applied.
 */
export async function migrate(
  client: pg.ClientBase,
  directory: URL = MIGRATIONS_DIRECTORY,
): Promise<string[]> {
  await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const done = await client.query<{ version: string }>("SELECT version FROM schema_migrations");
    const alreadyApplied = new Set(done.rows.map((row) => row.version));

    const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
    const applied: string[] = [];
    for (const file of files) {
      const version = file.slice(0, -".sql".length);
      if (alreadyApplied.has(version)) {
        continue;
      }
      const sql = await readFile(new URL(file, directory), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      applied.push(version);
    }
    return applied;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK]);
  }
}

/** The role the API connects as, read from its connection string. */
export interface AppRole {
  readonly name: string;
  readonly password: string;
  readonly database: string;
}

export function appRoleFromUrl(connectionString: string): Result<AppRole, string> {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return err("the API's connection string is not a URL");
  }
  const name = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (name === "" || password === "" || database === "") {
    return err("the API's connection string needs a user, a password and a database");
  }
  return ok({ name, password, database });
}

/**
 * Creates the API's role if needed, sets its password and lets it read and
 * write the application tables, and nothing else: no DDL, no migration
 * history. Runs after every migration, so new tables are covered.
 */
export async function grantAppRole(client: pg.ClientBase, role: AppRole): Promise<void> {
  const name = pg.escapeIdentifier(role.name);
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = ${pg.escapeLiteral(role.name)}) THEN
        CREATE ROLE ${name} LOGIN;
      END IF;
    END
    $$`);
  await client.query(`ALTER ROLE ${name} WITH LOGIN PASSWORD ${pg.escapeLiteral(role.password)}`);
  await client.query(`GRANT CONNECT ON DATABASE ${pg.escapeIdentifier(role.database)} TO ${name}`);
  await client.query(`GRANT USAGE ON SCHEMA public TO ${name}`);
  await client.query(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${name}`,
  );
  await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${name}`);
  await client.query(`REVOKE ALL ON TABLE schema_migrations FROM ${name}`);
}
