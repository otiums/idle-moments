import { err, ok, type Result, type SpotifyEmbed } from "@idle-moments/shared";
import pg from "pg";
import { inject, injectable } from "tsyringe";
import { writeErrorOf, type WriteError } from "../DB/errors.js";
import { DB_POOL } from "../DB/pool.js";
import type { CatalogTable } from "./catalogTables.js";

/** An artist, album or song as the API returns it (checked against the table's output schema). */
export type CatalogItem = Record<string, unknown> & {
  readonly id: string;
  readonly spotifyId: string | null;
  readonly spotify: SpotifyEmbed;
};

/** What a write does to the cached Spotify oEmbed data. */
export type EmbedChange =
  | { readonly kind: "keep" }
  | {
      readonly kind: "set";
      readonly title: string | null;
      readonly thumbnailUrl: string | null;
      readonly checkedAt: Date | null;
    };

type Row = Record<string, unknown>;

// Table and column names come from CATALOG_TABLES, never from requests.
const identifier = (name: string) => pg.escapeIdentifier(name);
const placeholder = (position: number) => `$${String(position)}`;

@injectable()
export class CatalogRepository {
  constructor(@inject(DB_POOL) private readonly pool: pg.Pool) {}

  async list(
    table: CatalogTable,
    filters: Readonly<Record<string, string | undefined>>,
  ): Promise<CatalogItem[]> {
    const values: unknown[] = [];
    const conditions: string[] = [];
    for (const [field, value] of Object.entries(filters)) {
      const column = table.columns[field];
      if (value !== undefined && column !== undefined) {
        values.push(value);
        conditions.push(`${identifier(column)} = ${placeholder(values.length)}`);
      }
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await this.pool.query<Row>(
      `SELECT * FROM ${identifier(table.table)} ${where} ORDER BY ${identifier(table.orderBy)}, id`,
      values,
    );
    return result.rows.map((row) => toItem(table, row));
  }

  async get(table: CatalogTable, id: string): Promise<CatalogItem | undefined> {
    const result = await this.pool.query<Row>(
      `SELECT * FROM ${identifier(table.table)} WHERE id = $1`,
      [id],
    );
    const [row] = result.rows;
    return row === undefined ? undefined : toItem(table, row);
  }

  async create(
    table: CatalogTable,
    fields: Readonly<Record<string, unknown>>,
    embed: EmbedChange,
    editor: string,
  ): Promise<Result<CatalogItem, WriteError>> {
    const assignments = {
      ...columnValues(table, fields),
      ...embedColumns(embed),
      updated_by: editor,
    };
    const columns = Object.keys(assignments);
    const created = await this.write(
      table,
      `INSERT INTO ${identifier(table.table)} (${columns.map(identifier).join(", ")})
       VALUES (${columns.map((_, index) => placeholder(index + 1)).join(", ")})
       RETURNING *`,
      Object.values(assignments),
    );
    if (!created.ok) {
      return created;
    }
    if (created.value === undefined) {
      throw new Error("INSERT returned no row");
    }
    return ok(created.value);
  }

  /** Returns ok(undefined) when there is no such item. */
  async update(
    table: CatalogTable,
    id: string,
    fields: Readonly<Record<string, unknown>>,
    embed: EmbedChange,
    editor: string,
  ): Promise<Result<CatalogItem | undefined, WriteError>> {
    const assignments = {
      ...columnValues(table, fields),
      ...embedColumns(embed),
      updated_by: editor,
    };
    const sets = Object.keys(assignments).map(
      (column, index) => `${identifier(column)} = ${placeholder(index + 2)}`,
    );
    return this.write(
      table,
      `UPDATE ${identifier(table.table)} SET ${sets.join(", ")}, updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [id, ...Object.values(assignments)],
    );
  }

  private async write(
    table: CatalogTable,
    sql: string,
    values: unknown[],
  ): Promise<Result<CatalogItem | undefined, WriteError>> {
    try {
      const [row] = (await this.pool.query<Row>(sql, values)).rows;
      return ok(row === undefined ? undefined : toItem(table, row));
    } catch (error) {
      const writeError = writeErrorOf(error);
      if (writeError !== undefined) {
        return err(writeError);
      }
      throw error;
    }
  }
}

function columnValues(table: CatalogTable, fields: Readonly<Record<string, unknown>>): Row {
  const values: Row = {};
  for (const [field, column] of Object.entries(table.columns)) {
    if (fields[field] !== undefined) {
      values[column] = fields[field];
    }
  }
  return values;
}

function embedColumns(embed: EmbedChange): Row {
  if (embed.kind === "keep") {
    return {};
  }
  return {
    spotify_title: embed.title,
    spotify_thumbnail_url: embed.thumbnailUrl,
    spotify_checked_at: embed.checkedAt,
  };
}

function toItem(table: CatalogTable, row: Row): CatalogItem {
  const item: Row = { id: row.id };
  for (const [field, column] of Object.entries(table.columns)) {
    item[field] = row[column];
  }
  item.spotify = {
    title: row.spotify_title,
    thumbnailUrl: row.spotify_thumbnail_url,
    checkedAt: row.spotify_checked_at instanceof Date ? row.spotify_checked_at.toISOString() : null,
  };
  item.updatedAt = row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at;
  item.updatedBy = row.updated_by;
  // The output schema is the contract with the clients: every item is checked against it.
  return table.outputSchema.parse(item) as CatalogItem;
}
