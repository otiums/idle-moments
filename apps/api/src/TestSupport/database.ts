import { randomUUID } from "node:crypto";
import pg from "pg";

/** The Postgres of compose.yaml, as its superuser. TEST_DATABASE_URL overrides it. */
const ADMIN_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/postgres";

export interface TestDatabase {
  readonly name: string;
  /** As the superuser, which stands in for the migrator. */
  readonly url: string;
  /** The same database as another role. */
  urlAs(role: string, password: string): string;
  drop(): Promise<void>;
}

/** A new, empty database, so test files can run in parallel. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = uniqueName("test");
  await asAdmin((client) => client.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`));
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  return {
    name,
    url: url.toString(),
    urlAs(role, password) {
      const asRole = new URL(url);
      asRole.username = encodeURIComponent(role);
      asRole.password = encodeURIComponent(password);
      return asRole.toString();
    },
    async drop() {
      await asAdmin((client) =>
        client.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(name)} WITH (FORCE)`),
      );
    },
  };
}

/** Roles belong to the whole server, not to one database: drop them after the database. */
export async function dropRole(name: string): Promise<void> {
  await asAdmin((client) => client.query(`DROP ROLE IF EXISTS ${pg.escapeIdentifier(name)}`));
}

export function uniqueName(prefix: string): string {
  return `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
}

/** A client on `url` that `use` can query; always closed afterwards. */
export async function withClient<T>(url: string, use: (client: pg.Client) => Promise<T>) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await use(client);
  } finally {
    await client.end();
  }
}

function asAdmin<T>(use: (client: pg.Client) => Promise<T>): Promise<T> {
  return withClient(ADMIN_URL, use);
}
