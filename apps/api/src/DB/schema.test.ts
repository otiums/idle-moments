import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../TestSupport/database.js";
import { migrate } from "./migrations.js";

// The constraints that keep the content model consistent (SPEC section 7).

let database: TestDatabase;
let client: pg.Client;

beforeAll(async () => {
  database = await createTestDatabase();
  client = new pg.Client({ connectionString: database.url });
  await client.connect();
  await migrate(client);
});

afterAll(async () => {
  await client.end();
  await database.drop();
});

async function insert(sql: string, values: unknown[] = []): Promise<string> {
  const result = await client.query<{ id: string }>(`${sql} RETURNING id`, values);
  const [row] = result.rows;
  if (row === undefined) {
    throw new Error("nothing inserted");
  }
  return row.id;
}

const artist = (slug: string) =>
  insert("INSERT INTO artists (slug, name, updated_by) VALUES ($1, $1, 'test')", [slug]);
const album = (artistId: string, slug: string) =>
  insert(
    "INSERT INTO albums (artist_id, slug, title, kind, updated_by) VALUES ($1, $2, $2, 'album', 'test')",
    [artistId, slug],
  );

describe("the catalog", () => {
  it.each(["Idle Moments", "idle_moments", "-idle", "idle--moments", ""])(
    "rejects the slug %j",
    async (slug) => {
      await expect(artist(slug)).rejects.toMatchObject({ code: "23514" }); // check_violation
    },
  );

  it("rejects a Spotify ID that is not 22 base-62 characters", async () => {
    await expect(
      insert(
        "INSERT INTO artists (slug, name, spotify_id, updated_by) VALUES ('x', 'x', 'too-short', 'test')",
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("only knows albums and EPs", async () => {
    const artistId = await artist("kind-check");
    await expect(
      insert(
        "INSERT INTO albums (artist_id, slug, title, kind, updated_by) VALUES ($1, 'single', 'Single', 'single', 'test')",
        [artistId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("articles", () => {
  it("must be about exactly one catalog item of their own type", async () => {
    const artistId = await artist("subject-check");
    const albumId = await album(artistId, "subject-check-album");

    await expect(
      insert("INSERT INTO articles (type, artist_id, updated_by) VALUES ('album', $1, 'test')", [
        artistId,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      insert(
        "INSERT INTO articles (type, album_id, artist_id, updated_by) VALUES ('album', $1, $2, 'test')",
        [albumId, artistId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      insert("INSERT INTO articles (type, album_id, updated_by) VALUES ('album', $1, 'test')", [
        albumId,
      ]),
    ).resolves.toEqual(expect.any(String));
  });

  it("allow one article per day, whatever their type", async () => {
    const artistId = await artist("one-per-day");
    const albumId = await album(artistId, "one-per-day-album");
    await insert(
      "INSERT INTO articles (type, album_id, publish_date, updated_by) VALUES ('album', $1, '2027-01-01', 'test')",
      [albumId],
    );

    await expect(
      insert(
        "INSERT INTO articles (type, artist_id, publish_date, updated_by) VALUES ('artist', $1, '2027-01-01', 'test')",
        [artistId],
      ),
    ).rejects.toMatchObject({ code: "23505" }); // unique_violation
  });

  it("need a publish date once they leave the drafts", async () => {
    const artistId = await artist("dated");

    await expect(
      insert(
        "INSERT INTO articles (type, artist_id, status, updated_by) VALUES ('artist', $1, 'scheduled', 'test')",
        [artistId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("have one text per language", async () => {
    const artistId = await artist("translated");
    const articleId = await insert(
      "INSERT INTO articles (type, artist_id, updated_by) VALUES ('artist', $1, 'test')",
      [artistId],
    );
    const translate = (locale: string) =>
      client.query(
        "INSERT INTO article_translations (article_id, locale, title, updated_by) VALUES ($1, $2, 'Title', 'test')",
        [articleId, locale],
      );

    await translate("en");
    await translate("pt-BR");
    await expect(translate("en")).rejects.toMatchObject({ code: "23505" });
    await expect(translate("English")).rejects.toMatchObject({ code: "23514" });
  });
});
