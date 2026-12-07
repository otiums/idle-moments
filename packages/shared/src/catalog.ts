import { z } from "zod";

// The catalog: facts about the music, not translated (SPEC section 7).
// The same rules as the database constraints, so the API rejects bad input
// with a clear message before Postgres would.

export const SlugSchema = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use lowercase letters and digits, words joined by dashes");

export const SpotifyIdSchema = z
  .string()
  .regex(/^[0-9A-Za-z]{22}$/, "a Spotify ID is 22 letters and digits");

const NameSchema = z.string().trim().min(1).max(200);
const YearSchema = z.int().min(1900).max(2100);

/** What Spotify's oEmbed endpoint returned when the item was last saved. */
export const SpotifyEmbedSchema = z.object({
  title: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  checkedAt: z.iso.datetime({ offset: true }).nullable(),
});

const Audit = {
  id: z.uuid(),
  spotify: SpotifyEmbedSchema,
  updatedAt: z.iso.datetime({ offset: true }),
  updatedBy: z.string(),
};

// Each item has its fields without defaults (for PATCH, where a missing field
// means "unchanged"), the input for creation (with defaults) and the output.

const ArtistFields = z.object({
  slug: SlugSchema,
  name: NameSchema,
  spotifyId: SpotifyIdSchema.nullable(),
});
export const ArtistInputSchema = ArtistFields.extend({
  spotifyId: ArtistFields.shape.spotifyId.default(null),
});
export const ArtistPatchSchema = ArtistFields.partial();
export const ArtistSchema = ArtistFields.extend(Audit);

export const ALBUM_KINDS = ["album", "ep"] as const;

const AlbumFields = z.object({
  artistId: z.uuid(),
  slug: SlugSchema,
  title: NameSchema,
  kind: z.enum(ALBUM_KINDS),
  releaseYear: YearSchema.nullable(),
  genres: z.array(z.string().trim().min(1).max(50)).max(10),
  spotifyId: SpotifyIdSchema.nullable(),
});
export const AlbumInputSchema = AlbumFields.extend({
  releaseYear: AlbumFields.shape.releaseYear.default(null),
  genres: AlbumFields.shape.genres.default([]),
  spotifyId: AlbumFields.shape.spotifyId.default(null),
});
export const AlbumPatchSchema = AlbumFields.partial();
export const AlbumSchema = AlbumFields.extend(Audit);

const SongFields = z.object({
  artistId: z.uuid(),
  albumId: z.uuid().nullable(),
  slug: SlugSchema,
  title: NameSchema,
  releaseYear: YearSchema.nullable(),
  spotifyId: SpotifyIdSchema.nullable(),
});
export const SongInputSchema = SongFields.extend({
  albumId: SongFields.shape.albumId.default(null),
  releaseYear: SongFields.shape.releaseYear.default(null),
  spotifyId: SongFields.shape.spotifyId.default(null),
});
export const SongPatchSchema = SongFields.partial();
export const SongSchema = SongFields.extend(Audit);

export type ArtistInput = z.input<typeof ArtistInputSchema>;
export type ArtistPatch = z.infer<typeof ArtistPatchSchema>;
export type Artist = z.infer<typeof ArtistSchema>;
export type AlbumInput = z.input<typeof AlbumInputSchema>;
export type AlbumPatch = z.infer<typeof AlbumPatchSchema>;
export type Album = z.infer<typeof AlbumSchema>;
export type SongInput = z.input<typeof SongInputSchema>;
export type SongPatch = z.infer<typeof SongPatchSchema>;
export type Song = z.infer<typeof SongSchema>;
export type SpotifyEmbed = z.infer<typeof SpotifyEmbedSchema>;
