import { FETCH } from "../Catalog/SpotifyOEmbed.js";
import { grantAppRole, migrate } from "../DB/migrations.js";
import { createTestDatabase, dropRole, uniqueName, withClient } from "./database.js";
import { startTestServer } from "./testServer.js";
import { signToken } from "./tokens.js";

/** A stand-in for Spotify's oEmbed endpoint that tests control. */
export interface FakeSpotify {
  /** oEmbed answers by Spotify page URL; any other page is a 404. */
  readonly pages: Map<string, { title: string; thumbnail_url: string }>;
  /** When true, every request fails as if Spotify were unreachable. */
  down: boolean;
  readonly requests: string[];
}

export interface ApiResponse {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;
}

export interface EditorApi {
  readonly spotify: FakeSpotify;
  /**
   * Calls the API with an editor's token (articles:read and articles:write).
   * `token: null` sends none; a string sends that one.
   */
  call(
    method: string,
    path: string,
    options?: { body?: unknown; rawBody?: string; token?: string | null },
  ): Promise<ApiResponse>;
  close(): Promise<void>;
}

/**
 * The whole API on a migrated database of its own, connected as a limited
 * role like in production, with a fake Spotify.
 */
export async function startEditorApi(): Promise<EditorApi> {
  const database = await createTestDatabase();
  const role = uniqueName("app");
  const password = uniqueName("password");
  await withClient(database.url, async (client) => {
    await migrate(client);
    await grantAppRole(client, { name: role, password, database: database.name });
  });

  const spotify: FakeSpotify = { pages: new Map(), down: false, requests: [] };
  const fakeFetch = (input: string | URL | Request): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    spotify.requests.push(url.toString());
    if (spotify.down) {
      return Promise.reject(new TypeError("fetch failed"));
    }
    const page = spotify.pages.get(url.searchParams.get("url") ?? "");
    return Promise.resolve(
      page === undefined ? new Response("Not found", { status: 404 }) : Response.json(page),
    );
  };

  const server = await startTestServer(
    { databaseUrl: database.urlAs(role, password) },
    (container) => container.register(FETCH, { useValue: fakeFetch }),
  );
  const editorToken = await signToken({
    sub: "auth0|editor",
    permissions: ["articles:read", "articles:write"],
  });

  return {
    spotify,
    async call(method, path, options = {}) {
      const token = options.token === undefined ? editorToken : options.token;
      const headers: Record<string, string> = {};
      if (token !== null) {
        headers.authorization = `Bearer ${token}`;
      }
      let body: string | undefined;
      if (options.rawBody !== undefined || options.body !== undefined) {
        headers["content-type"] = "application/json";
        body = options.rawBody ?? JSON.stringify(options.body);
      }
      const response = await fetch(`${server.baseUrl}${path}`, { method, headers, body });
      const text = await response.text();
      return {
        status: response.status,
        headers: response.headers,
        body: text === "" ? undefined : (JSON.parse(text) as unknown),
      };
    },
    async close() {
      await server.close();
      await database.drop();
      await dropRole(role);
    },
  };
}
