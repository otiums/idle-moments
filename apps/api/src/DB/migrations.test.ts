import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createTestDatabase,
  dropRole,
  type TestDatabase,
  uniqueName,
  withClient,
} from "../TestSupport/database.js";
import { appRoleFromUrl, grantAppRole, migrate } from "./migrations.js";

describe("migrate", () => {
  let database: TestDatabase;

  beforeEach(async () => {
    database = await createTestDatabase();
  });

  afterEach(async () => {
    await database.drop();
  });

  it("applies every migration once", async () => {
    await withClient(database.url, async (client) => {
      expect(await migrate(client)).toContain("0001_catalog_and_articles");
      expect(await migrate(client)).toEqual([]);
    });
  });

  it("lets only one of two concurrent runners apply a migration", async () => {
    const [first, second] = await Promise.all([
      withClient(database.url, (client) => migrate(client)),
      withClient(database.url, (client) => migrate(client)),
    ]);

    expect([...first, ...second].filter((version) => version.startsWith("0001"))).toHaveLength(1);
  });

  it("rolls a failing migration back and does not record it", async () => {
    const directory = await mkdtemp(join(tmpdir(), "migrations-"));
    try {
      await writeFile(join(directory, "0001_good.sql"), "CREATE TABLE good (id int);");
      await writeFile(
        join(directory, "0002_bad.sql"),
        "CREATE TABLE half_done (id int); SELECT 1 / 0;",
      );

      await withClient(database.url, async (client) => {
        await expect(migrate(client, pathToFileURL(`${directory}/`))).rejects.toMatchObject({
          code: "22012", // division_by_zero
        });
        const tables = await client.query<{ name: string }>(
          "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1",
        );
        const versions = await client.query<{ version: string }>(
          "SELECT version FROM schema_migrations",
        );

        expect(tables.rows.map((row) => row.name)).toEqual(["good", "schema_migrations"]);
        expect(versions.rows).toEqual([{ version: "0001_good" }]);
      });
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});

describe("appRoleFromUrl", () => {
  it("reads the role, its password and the database", () => {
    const role = appRoleFromUrl("postgresql://app:p%40ss@db.example:5432/idle_moments?x=1");

    expect(role).toEqual({
      ok: true,
      value: { name: "app", password: "p@ss", database: "idle_moments" },
    });
  });

  it.each([
    ["not a URL", "nope"],
    ["no password", "postgresql://app@db.example/idle_moments"],
    ["no database", "postgresql://app:secret@db.example/"],
  ])("rejects a connection string with %s", (_case, connectionString) => {
    expect(appRoleFromUrl(connectionString).ok).toBe(false);
  });
});

describe("grantAppRole", () => {
  let database: TestDatabase;
  let roleName: string;

  beforeEach(async () => {
    database = await createTestDatabase();
    roleName = uniqueName("app");
    await withClient(database.url, async (client) => {
      await migrate(client);
      await grantAppRole(client, {
        name: roleName,
        password: "first-password",
        database: database.name,
      });
    });
  });

  afterEach(async () => {
    await database.drop();
    await dropRole(roleName);
  });

  const asApp = <T>(use: Parameters<typeof withClient<T>>[1], password = "first-password") =>
    withClient(database.urlAs(roleName, password), use);

  it("lets the API read and write the application tables", async () => {
    await asApp(async (client) => {
      await client.query(
        "INSERT INTO artists (slug, name, updated_by) VALUES ('grant-green', 'Grant Green', 'test')",
      );
      const artists = await client.query<{ name: string }>("SELECT name FROM artists");

      expect(artists.rows).toEqual([{ name: "Grant Green" }]);
    });
  });

  it("does not let the API change the schema", async () => {
    await asApp(async (client) => {
      await expect(client.query("CREATE TABLE intruder (id int)")).rejects.toMatchObject({
        code: "42501", // insufficient_privilege
      });
      await expect(client.query("DROP TABLE artists")).rejects.toMatchObject({ code: "42501" });
    });
  });

  it("keeps the migration history out of the API's reach", async () => {
    await asApp(async (client) => {
      await expect(client.query("SELECT * FROM schema_migrations")).rejects.toMatchObject({
        code: "42501",
      });
    });
  });

  it("sets a new password when it changes", async () => {
    await withClient(database.url, (client) =>
      grantAppRole(client, {
        name: roleName,
        password: "second-password",
        database: database.name,
      }),
    );

    await expect(asApp(() => Promise.resolve())).rejects.toMatchObject({ code: "28P01" });
    await expect(asApp(() => Promise.resolve(), "second-password")).resolves.toBeUndefined();
  });
});
