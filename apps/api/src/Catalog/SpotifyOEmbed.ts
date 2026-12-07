import { err, ok, type Result } from "@idle-moments/shared";
import { inject, injectable, type InjectionToken } from "tsyringe";
import { z } from "zod";

/** The fetch the API uses for outside services: the real one, a fake in tests. */
export const FETCH: InjectionToken<typeof fetch> = Symbol("Fetch");

export type SpotifyKind = "artist" | "album" | "track";

export interface OEmbedData {
  readonly title: string | null;
  readonly thumbnailUrl: string | null;
}

const OEmbedResponseSchema = z.object({
  title: z.string().optional(),
  thumbnail_url: z.url().optional(),
});

/**
 * Spotify's oEmbed endpoint: no API key, returns the title and the cover.
 * The Web API is not used (SPEC section 3).
 */
@injectable()
export class SpotifyOEmbed {
  constructor(@inject(FETCH) private readonly fetchFn: typeof fetch) {}

  async resolve(kind: SpotifyKind, spotifyId: string): Promise<Result<OEmbedData, string>> {
    const page = `https://open.spotify.com/${kind}/${spotifyId}`;
    try {
      const response = await this.fetchFn(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(page)}`,
        { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5_000) },
      );
      if (!response.ok) {
        return err(`Spotify answered ${String(response.status)}`);
      }
      const body = OEmbedResponseSchema.safeParse(await response.json());
      if (!body.success) {
        return err("Spotify's answer was not the expected oEmbed document");
      }
      return ok({ title: body.data.title ?? null, thumbnailUrl: body.data.thumbnail_url ?? null });
    } catch (error) {
      return err(error instanceof Error ? error.message : String(error));
    }
  }
}
