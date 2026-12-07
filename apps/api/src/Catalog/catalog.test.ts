import { AlbumSchema, ArtistSchema, ErrorResponseSchema, SongSchema } from "@idle-moments/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startEditorApi, type EditorApi } from "../TestSupport/editorApi.js";
import { signToken } from "../TestSupport/tokens.js";

// Every test uses its own slugs and Spotify IDs: they share one database.

let api: EditorApi;

beforeAll(async () => {
  api = await startEditorApi();
});

afterAll(async () => {
  await api.close();
});

/** A Spotify ID made of 22 base-62 characters, different for every `seed`. */
const spotifyId = (seed: string) => seed.padEnd(22, "0").slice(0, 22);
const artistPage = (id: string) => `https://open.spotify.com/artist/${id}`;

async function createArtist(slug: string, extra: Record<string, unknown> = {}) {
  const response = await api.call("POST", "/v1/editor/artists", {
    body: { slug, name: slug, ...extra },
  });
  expect(response.status).toBe(201);
  return ArtistSchema.parse(response.body);
}

const errorOf = (body: unknown) => ErrorResponseSchema.parse(body).error;

describe("access", () => {
  it("needs a token", async () => {
    expect((await api.call("GET", "/v1/editor/artists", { token: null })).status).toBe(401);
  });

  it("lets a token with articles:read read but not write", async () => {
    const reader = await signToken({ permissions: ["articles:read"] });

    expect((await api.call("GET", "/v1/editor/artists", { token: reader })).status).toBe(200);
    const write = await api.call("POST", "/v1/editor/artists", {
      token: reader,
      body: { slug: "reader-artist", name: "Nope" },
    });
    expect(write.status).toBe(403);
  });
});

describe("artists", () => {
  it("are created with the cover Spotify gives, and the editor recorded", async () => {
    const id = spotifyId("grantgreen");
    api.spotify.pages.set(artistPage(id), {
      title: "Grant Green",
      thumbnail_url: "https://i.scdn.co/image/grant-green",
    });

    const response = await api.call("POST", "/v1/editor/artists", {
      body: { slug: "grant-green", name: "Grant Green", spotifyId: id },
    });

    expect(response.status).toBe(201);
    const artist = ArtistSchema.parse(response.body);
    expect(response.headers.get("location")).toBe(`/v1/editor/artists/${artist.id}`);
    expect(artist).toMatchObject({
      slug: "grant-green",
      name: "Grant Green",
      spotifyId: id,
      spotify: { title: "Grant Green", thumbnailUrl: "https://i.scdn.co/image/grant-green" },
      updatedBy: "auth0|editor",
    });
    expect(artist.spotify.checkedAt).not.toBeNull();
    expect(api.spotify.requests).toContain(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(artistPage(id))}`,
    );
  });

  it("are saved without a cover when Spotify does not answer, and the next save tries again", async () => {
    const id = spotifyId("larryyoung");
    api.spotify.down = true;
    const artist = await createArtist("larry-young", { spotifyId: id });
    api.spotify.down = false;

    expect(artist.spotify).toEqual({ title: null, thumbnailUrl: null, checkedAt: null });

    api.spotify.pages.set(artistPage(id), {
      title: "Larry Young",
      thumbnail_url: "https://i.scdn.co/image/larry-young",
    });
    const saved = await api.call("PATCH", `/v1/editor/artists/${artist.id}`, { body: {} });

    expect(ArtistSchema.parse(saved.body).spotify.title).toBe("Larry Young");
  });

  it("keep their cover when the Spotify ID does not change", async () => {
    const id = spotifyId("elvinjones");
    api.spotify.pages.set(artistPage(id), {
      title: "Elvin Jones",
      thumbnail_url: "https://i.scdn.co/x",
    });
    const artist = await createArtist("elvin-jones", { spotifyId: id });
    const requestsBefore = api.spotify.requests.length;

    const renamed = await api.call("PATCH", `/v1/editor/artists/${artist.id}`, {
      body: { name: "Elvin Ray Jones" },
    });

    expect(ArtistSchema.parse(renamed.body)).toMatchObject({
      name: "Elvin Ray Jones",
      spotify: { title: "Elvin Jones" },
    });
    expect(api.spotify.requests).toHaveLength(requestsBefore);
  });

  it("lose their cover when the Spotify ID is removed", async () => {
    const id = spotifyId("hankmobley");
    api.spotify.pages.set(artistPage(id), {
      title: "Hank Mobley",
      thumbnail_url: "https://i.scdn.co/y",
    });
    const artist = await createArtist("hank-mobley", { spotifyId: id });

    const cleared = await api.call("PATCH", `/v1/editor/artists/${artist.id}`, {
      body: { spotifyId: null },
    });

    expect(ArtistSchema.parse(cleared.body)).toMatchObject({
      spotifyId: null,
      spotify: { title: null, thumbnailUrl: null, checkedAt: null },
    });
  });

  it("are refused field by field when the input is not valid", async () => {
    const response = await api.call("POST", "/v1/editor/artists", {
      body: { slug: "Not A Slug", name: "", spotifyId: "short" },
    });

    expect(response.status).toBe(400);
    const error = errorOf(response.body);
    expect(error.code).toBe("invalid_request");
    expect(error.issues?.map((issue) => issue.path).sort()).toEqual(["name", "slug", "spotifyId"]);
  });

  it("cannot take a slug already used", async () => {
    await createArtist("lee-morgan");

    const response = await api.call("POST", "/v1/editor/artists", {
      body: { slug: "lee-morgan", name: "Another Lee Morgan" },
    });

    expect(response.status).toBe(409);
    expect(errorOf(response.body).issues).toEqual([{ path: "slug", message: "already used" }]);
  });

  it("answer 404 for an unknown or malformed ID", async () => {
    const unknown = "0198f2c4-0000-7000-8000-000000000000";

    expect((await api.call("GET", `/v1/editor/artists/${unknown}`)).status).toBe(404);
    expect((await api.call("GET", "/v1/editor/artists/not-an-id")).status).toBe(404);
    expect((await api.call("PATCH", `/v1/editor/artists/${unknown}`, { body: {} })).status).toBe(
      404,
    );
  });

  it("refuse a body that is not JSON", async () => {
    const response = await api.call("POST", "/v1/editor/artists", { rawBody: "{not json" });

    expect(response.status).toBe(400);
    expect(errorOf(response.body).code).toBe("invalid_json");
  });
});

describe("albums", () => {
  it("are created and updated", async () => {
    const artist = await createArtist("wayne-shorter");

    const created = await api.call("POST", "/v1/editor/albums", {
      body: { artistId: artist.id, slug: "speak-no-evil", title: "Speak No Evil", kind: "album" },
    });
    expect(created.status).toBe(201);
    const album = AlbumSchema.parse(created.body);
    expect(album).toMatchObject({ releaseYear: null, genres: [], spotifyId: null });

    const updated = await api.call("PATCH", `/v1/editor/albums/${album.id}`, {
      body: { releaseYear: 1966, genres: ["jazz", "post-bop"] },
    });

    expect(updated.status).toBe(200);
    expect(AlbumSchema.parse(updated.body)).toMatchObject({
      title: "Speak No Evil",
      releaseYear: 1966,
      genres: ["jazz", "post-bop"],
    });
  });

  it("keep the fields a PATCH leaves out", async () => {
    const artist = await createArtist("herbie-hancock");
    const created = await api.call("POST", "/v1/editor/albums", {
      body: {
        artistId: artist.id,
        slug: "maiden-voyage",
        title: "Maiden Voyage",
        kind: "album",
        releaseYear: 1965,
        genres: ["jazz"],
      },
    });
    const album = AlbumSchema.parse(created.body);

    const renamed = await api.call("PATCH", `/v1/editor/albums/${album.id}`, {
      body: { title: "Maiden Voyage (Remastered)" },
    });

    expect(AlbumSchema.parse(renamed.body)).toMatchObject({
      title: "Maiden Voyage (Remastered)",
      releaseYear: 1965,
      genres: ["jazz"],
      kind: "album",
    });
  });

  it("must belong to an artist that exists", async () => {
    const response = await api.call("POST", "/v1/editor/albums", {
      body: {
        artistId: "0198f2c4-0000-7000-8000-000000000001",
        slug: "orphan",
        title: "Orphan",
        kind: "ep",
      },
    });

    expect(response.status).toBe(400);
    expect(errorOf(response.body)).toMatchObject({
      code: "invalid_reference",
      issues: [{ path: "artistId", message: "no such artist" }],
    });
  });

  it("can be listed for one artist", async () => {
    const first = await createArtist("first-artist");
    const second = await createArtist("second-artist");
    for (const [artist, slug] of [
      [first, "first-album"],
      [second, "second-album"],
    ] as const) {
      await api.call("POST", "/v1/editor/albums", {
        body: { artistId: artist.id, slug, title: slug, kind: "album" },
      });
    }

    const listed = await api.call("GET", `/v1/editor/albums?artistId=${first.id}`);

    expect(
      AlbumSchema.array()
        .parse(listed.body)
        .map((album) => album.slug),
    ).toEqual(["first-album"]);
  });
});

describe("songs", () => {
  it("can belong to an album, which must exist", async () => {
    const artist = await createArtist("song-artist");
    const album = AlbumSchema.parse(
      (
        await api.call("POST", "/v1/editor/albums", {
          body: { artistId: artist.id, slug: "song-album", title: "Song Album", kind: "album" },
        })
      ).body,
    );

    const created = await api.call("POST", "/v1/editor/songs", {
      body: { artistId: artist.id, albumId: album.id, slug: "a-song", title: "A Song" },
    });
    const orphan = await api.call("POST", "/v1/editor/songs", {
      body: {
        artistId: artist.id,
        albumId: "0198f2c4-0000-7000-8000-000000000002",
        slug: "orphan-song",
        title: "Orphan",
      },
    });

    expect(created.status).toBe(201);
    expect(SongSchema.parse(created.body).albumId).toBe(album.id);
    expect(orphan.status).toBe(400);
    expect(errorOf(orphan.body).issues).toEqual([{ path: "albumId", message: "no such album" }]);
  });
});
