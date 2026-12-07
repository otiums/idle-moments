import {
  AlbumInputSchema,
  AlbumPatchSchema,
  AlbumSchema,
  ArtistInputSchema,
  ArtistPatchSchema,
  ArtistSchema,
  SongInputSchema,
  SongPatchSchema,
  SongSchema,
} from "@idle-moments/shared";
import { z } from "zod";
import type { SpotifyKind } from "./SpotifyOEmbed.js";

type Fields = Record<string, unknown>;

/** One kind of catalog item: how it is stored, validated and named. */
export interface CatalogTable {
  /** The table, and the last segment of its routes. */
  readonly table: "artists" | "albums" | "songs";
  /** One item, in messages. */
  readonly noun: string;
  readonly spotifyKind: SpotifyKind;
  /** Field of the API → column, for every field an editor sets. */
  readonly columns: Readonly<Record<string, string>>;
  readonly orderBy: string;
  /** Query parameters that narrow the list. */
  readonly filterSchema: z.ZodType<Readonly<Record<string, string | undefined>>>;
  readonly inputSchema: z.ZodType<Fields>;
  readonly patchSchema: z.ZodType<Fields>;
  readonly outputSchema: z.ZodType<Fields>;
}

const byArtist = z.object({ artistId: z.uuid().optional() });

export const CATALOG_TABLES: readonly CatalogTable[] = [
  {
    table: "artists",
    noun: "artist",
    spotifyKind: "artist",
    columns: { slug: "slug", name: "name", spotifyId: "spotify_id" },
    orderBy: "name",
    filterSchema: z.object({}),
    inputSchema: ArtistInputSchema,
    patchSchema: ArtistPatchSchema,
    outputSchema: ArtistSchema,
  },
  {
    table: "albums",
    noun: "album",
    spotifyKind: "album",
    columns: {
      artistId: "artist_id",
      slug: "slug",
      title: "title",
      kind: "kind",
      releaseYear: "release_year",
      genres: "genres",
      spotifyId: "spotify_id",
    },
    orderBy: "title",
    filterSchema: byArtist,
    inputSchema: AlbumInputSchema,
    patchSchema: AlbumPatchSchema,
    outputSchema: AlbumSchema,
  },
  {
    table: "songs",
    noun: "song",
    spotifyKind: "track",
    columns: {
      artistId: "artist_id",
      albumId: "album_id",
      slug: "slug",
      title: "title",
      releaseYear: "release_year",
      spotifyId: "spotify_id",
    },
    orderBy: "title",
    filterSchema: byArtist.extend({ albumId: z.uuid().optional() }),
    inputSchema: SongInputSchema,
    patchSchema: SongPatchSchema,
    outputSchema: SongSchema,
  },
];
