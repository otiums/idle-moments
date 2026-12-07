import { describe, expect, it } from "vitest";
import { SpotifyOEmbed } from "./SpotifyOEmbed.js";

function spotifyAnswering(response: Response | Error) {
  const requested: string[] = [];
  const fetchFn = (input: string | URL | Request): Promise<Response> => {
    requested.push(input instanceof Request ? input.url : input.toString());
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
  };
  return { spotify: new SpotifyOEmbed(fetchFn), requested };
}

describe("SpotifyOEmbed", () => {
  it("asks oEmbed about the item's Spotify page and returns its title and cover", async () => {
    const { spotify, requested } = spotifyAnswering(
      Response.json({ title: "Idle Moments", thumbnail_url: "https://i.scdn.co/image/abc" }),
    );

    const result = await spotify.resolve("album", "4zDMqGJ0nxvCqU0YiWr4o1");

    expect(requested).toEqual([
      "https://open.spotify.com/oembed?url=https%3A%2F%2Fopen.spotify.com%2Falbum%2F4zDMqGJ0nxvCqU0YiWr4o1",
    ]);
    expect(result).toEqual({
      ok: true,
      value: { title: "Idle Moments", thumbnailUrl: "https://i.scdn.co/image/abc" },
    });
  });

  it("accepts an answer without a cover", async () => {
    const { spotify } = spotifyAnswering(Response.json({ title: "Untitled" }));

    expect(await spotify.resolve("track", "4zDMqGJ0nxvCqU0YiWr4o1")).toEqual({
      ok: true,
      value: { title: "Untitled", thumbnailUrl: null },
    });
  });

  it.each([
    ["an error status", new Response("Not found", { status: 404 })],
    ["an unexpected document", Response.json({ thumbnail_url: "not a URL" })],
    ["no answer", new TypeError("fetch failed")],
  ])("reports %s as a failure", async (_case, answer) => {
    const { spotify } = spotifyAnswering(answer);

    expect(await spotify.resolve("artist", "4zDMqGJ0nxvCqU0YiWr4o1")).toMatchObject({ ok: false });
  });
});
