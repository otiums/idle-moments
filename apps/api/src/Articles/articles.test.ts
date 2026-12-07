import {
  ArticleSchema,
  ArticleSummarySchema,
  ArtistSchema,
  AlbumSchema,
  ErrorResponseSchema,
  TranslationSchema,
} from "@idle-moments/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startEditorApi, type EditorApi } from "../TestSupport/editorApi.js";
import { signToken } from "../TestSupport/tokens.js";

let api: EditorApi;
let artistId: string;
let albumId: string;

beforeAll(async () => {
  api = await startEditorApi();
  const artist = await api.call("POST", "/v1/editor/artists", {
    body: { slug: "grant-green", name: "Grant Green" },
  });
  artistId = ArtistSchema.parse(artist.body).id;
  const album = await api.call("POST", "/v1/editor/albums", {
    body: { artistId, slug: "idle-moments", title: "Idle Moments", kind: "album" },
  });
  albumId = AlbumSchema.parse(album.body).id;
});

afterAll(async () => {
  await api.close();
});

async function createArticle(title: string) {
  const response = await api.call("POST", "/v1/editor/articles", {
    body: { type: "album", subjectId: albumId, translation: { title, body: "# Story" } },
  });
  expect(response.status).toBe(201);
  return ArticleSchema.parse(response.body);
}

describe("articles", () => {
  it("start as drafts about one catalog item, with their English text", async () => {
    const response = await api.call("POST", "/v1/editor/articles", {
      body: {
        type: "album",
        subjectId: albumId,
        translation: { title: "Fifteen minutes of grace", body: "It was *1963*." },
      },
    });

    expect(response.status).toBe(201);
    const article = ArticleSchema.parse(response.body);
    expect(response.headers.get("location")).toBe(`/v1/editor/articles/${article.id}`);
    expect(article).toMatchObject({
      type: "album",
      subjectId: albumId,
      status: "draft",
      publishDate: null,
      updatedBy: "auth0|editor",
      translations: [{ locale: "en", title: "Fifteen minutes of grace", body: "It was *1963*." }],
    });
  });

  it("must be about an item of their own type", async () => {
    const response = await api.call("POST", "/v1/editor/articles", {
      body: { type: "album", subjectId: artistId, translation: { title: "Wrong" } },
    });

    expect(response.status).toBe(400);
    expect(ErrorResponseSchema.parse(response.body).error.issues).toEqual([
      { path: "subjectId", message: "no such album" },
    ]);
  });

  it("can be about an artist", async () => {
    const response = await api.call("POST", "/v1/editor/articles", {
      body: { type: "artist", subjectId: artistId, translation: { title: "The guitarist" } },
    });

    expect(response.status).toBe(201);
    expect(ArticleSchema.parse(response.body).subjectId).toBe(artistId);
  });

  it("are translated one language at a time, English first", async () => {
    const article = await createArticle("Translated");
    const path = `/v1/editor/articles/${article.id}/translations/it`;

    const added = await api.call("PUT", path, { body: { title: "Tradotto", body: "Prima" } });
    const replaced = await api.call("PUT", path, { body: { title: "Tradotto", body: "Dopo" } });
    const read = await api.call("GET", `/v1/editor/articles/${article.id}`);

    expect(added.status).toBe(201);
    expect(replaced.status).toBe(200);
    expect(TranslationSchema.parse(replaced.body)).toMatchObject({ locale: "it", body: "Dopo" });
    expect(ArticleSchema.parse(read.body).translations.map((t) => [t.locale, t.body])).toEqual([
      ["en", "# Story"],
      ["it", "Dopo"],
    ]);
  });

  it("refuse a language tag that is not valid, and articles that do not exist", async () => {
    const article = await createArticle("Tags");
    const unknown = "0198f2c4-0000-7000-8000-000000000003";
    const body = { title: "Title" };

    const badTag = await api.call("PUT", `/v1/editor/articles/${article.id}/translations/Italian`, {
      body,
    });
    const missing = await api.call("PUT", `/v1/editor/articles/${unknown}/translations/it`, {
      body,
    });

    expect(badTag.status).toBe(400);
    expect(ErrorResponseSchema.parse(badTag.body).error.issues?.[0]?.path).toBe("locale");
    expect(missing.status).toBe(404);
    expect((await api.call("GET", `/v1/editor/articles/${unknown}`)).status).toBe(404);
  });

  it("are listed with their English title and languages, last changed first", async () => {
    const older = await createArticle("Older");
    const newer = await createArticle("Newer");
    await api.call("PUT", `/v1/editor/articles/${older.id}/translations/it`, {
      body: { title: "Più vecchio" },
    });

    const listed = ArticleSummarySchema.array().parse(
      (await api.call("GET", "/v1/editor/articles")).body,
    );

    const ids = listed.map((article) => article.id);
    expect(ids.indexOf(older.id)).toBeLessThan(ids.indexOf(newer.id));
    expect(listed.find((article) => article.id === older.id)).toMatchObject({
      title: "Older",
      locales: ["en", "it"],
    });
  });

  it("can be read but not written with articles:read only", async () => {
    const reader = await signToken({ permissions: ["articles:read"] });

    expect((await api.call("GET", "/v1/editor/articles", { token: reader })).status).toBe(200);
    const write = await api.call("POST", "/v1/editor/articles", {
      token: reader,
      body: { type: "artist", subjectId: artistId, translation: { title: "Nope" } },
    });
    expect(write.status).toBe(403);
  });
});
