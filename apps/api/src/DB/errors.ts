import pg from "pg";

/**
 * A write that Postgres refused for an expected reason: the value is already
 * taken (unique) or points to nothing (foreign key). Anything else is a bug.
 */
export type WriteError =
  | { readonly kind: "conflict"; readonly field: string; readonly message: string }
  | { readonly kind: "invalid-reference"; readonly field: string; readonly message: string };

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

/** What the default constraint names of our tables mean, by their ending. */
const FIELDS: readonly { suffix: string; field: string; taken: string; missing: string }[] = [
  { suffix: "_slug_key", field: "slug", taken: "already used", missing: "" },
  { suffix: "_spotify_id_key", field: "spotifyId", taken: "already used", missing: "" },
  {
    suffix: "_publish_date_key",
    field: "publishDate",
    taken: "another article has this date",
    missing: "",
  },
  { suffix: "_artist_id_fkey", field: "artistId", taken: "", missing: "no such artist" },
  { suffix: "_album_id_fkey", field: "albumId", taken: "", missing: "no such album" },
  { suffix: "_song_id_fkey", field: "songId", taken: "", missing: "no such song" },
];

/** Turns an expected database refusal into a WriteError; returns undefined otherwise. */
export function writeErrorOf(error: unknown): WriteError | undefined {
  if (!(error instanceof pg.DatabaseError) || error.constraint === undefined) {
    return undefined;
  }
  const { code, constraint } = error;
  const known = FIELDS.find((entry) => constraint.endsWith(entry.suffix));
  if (known === undefined) {
    return undefined;
  }
  if (code === UNIQUE_VIOLATION && known.taken !== "") {
    return { kind: "conflict", field: known.field, message: known.taken };
  }
  if (code === FOREIGN_KEY_VIOLATION && known.missing !== "") {
    return { kind: "invalid-reference", field: known.field, message: known.missing };
  }
  return undefined;
}
