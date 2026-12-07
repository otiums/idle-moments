import {
  ArticleSchema,
  ArticleSummarySchema,
  err,
  ok,
  TranslationSchema,
  type Article,
  type ArticleCreateSchema,
  type ArticleSummary,
  type ArticleType,
  type Result,
  type Translation,
  type TranslationInputSchema,
} from "@idle-moments/shared";
import pg from "pg";
import { inject, injectable } from "tsyringe";
import type { z } from "zod";
import { writeErrorOf, type WriteError } from "../DB/errors.js";
import { DB_POOL } from "../DB/pool.js";

/** The column of `articles` that points to the subject of each type. */
const SUBJECT_COLUMN: Readonly<Record<ArticleType, string>> = {
  album: "album_id",
  song: "song_id",
  artist: "artist_id",
};

type Row = Record<string, unknown>;

const ARTICLE_COLUMNS = `
  a.id, a.type, coalesce(a.album_id, a.song_id, a.artist_id) AS subject_id,
  a.status, a.publish_date, a.updated_at, a.updated_by`;

@injectable()
export class ArticleRepository {
  constructor(@inject(DB_POOL) private readonly pool: pg.Pool) {}

  /** Every article, most recently changed first, with its English title or its first one. */
  async list(): Promise<ArticleSummary[]> {
    const result = await this.pool.query<Row>(`
      SELECT ${ARTICLE_COLUMNS},
             (SELECT t.title FROM article_translations t WHERE t.article_id = a.id
               ORDER BY t.locale = 'en' DESC, t.created_at LIMIT 1) AS title,
             (SELECT coalesce(array_agg(t.locale ORDER BY t.locale), '{}')
                FROM article_translations t WHERE t.article_id = a.id) AS locales
      FROM articles a
      ORDER BY a.updated_at DESC, a.id`);
    return result.rows.map((row) =>
      ArticleSummarySchema.parse({ ...articleFields(row), title: row.title, locales: row.locales }),
    );
  }

  async get(id: string): Promise<Article | undefined> {
    const articles = await this.pool.query<Row>(
      `SELECT ${ARTICLE_COLUMNS} FROM articles a WHERE a.id = $1`,
      [id],
    );
    const [row] = articles.rows;
    if (row === undefined) {
      return undefined;
    }
    const translations = await this.pool.query<Row>(
      `SELECT * FROM article_translations WHERE article_id = $1
       ORDER BY locale = 'en' DESC, locale`,
      [id],
    );
    return ArticleSchema.parse({
      ...articleFields(row),
      translations: translations.rows.map(toTranslation),
    });
  }

  /** Creates a draft about an album, song or artist, with its first text. */
  async create(
    input: z.infer<typeof ArticleCreateSchema>,
    editor: string,
  ): Promise<Result<Article, WriteError>> {
    const client = await this.pool.connect();
    let id: string;
    try {
      await client.query("BEGIN");
      const created = await client.query<{ id: string }>(
        `INSERT INTO articles (type, ${pg.escapeIdentifier(SUBJECT_COLUMN[input.type])}, updated_by)
         VALUES ($1, $2, $3) RETURNING id`,
        [input.type, input.subjectId, editor],
      );
      id = firstRow(created).id;
      const { locale, title, body } = input.translation;
      await client.query(
        `INSERT INTO article_translations (article_id, locale, title, body, updated_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, locale, title, body, editor],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      const writeError = writeErrorOf(error);
      if (writeError?.kind === "invalid-reference") {
        // The subject column depends on the type; the request calls it subjectId.
        return err({ ...writeError, field: "subjectId", message: `no such ${input.type}` });
      }
      if (writeError !== undefined) {
        return err(writeError);
      }
      throw error;
    } finally {
      client.release();
    }
    const article = await this.get(id);
    if (article === undefined) {
      throw new Error("the article just created is missing");
    }
    return ok(article);
  }

  /**
   * Writes the text of an article in one language, adding it or replacing it.
   * Returns undefined when there is no such article.
   */
  async putTranslation(
    articleId: string,
    locale: string,
    input: z.infer<typeof TranslationInputSchema>,
    editor: string,
  ): Promise<{ translation: Translation; created: boolean } | undefined> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const touched = await client.query(
        "UPDATE articles SET updated_at = now(), updated_by = $2 WHERE id = $1",
        [articleId, editor],
      );
      if (touched.rowCount === 0) {
        await client.query("ROLLBACK");
        return undefined;
      }
      const written = await client.query<Row>(
        `INSERT INTO article_translations (article_id, locale, title, body, updated_by)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (article_id, locale) DO UPDATE
           SET title = excluded.title, body = excluded.body,
               updated_at = now(), updated_by = excluded.updated_by
         RETURNING *, (xmax = 0) AS created`,
        [articleId, locale, input.title, input.body, editor],
      );
      await client.query("COMMIT");
      const row = firstRow(written);
      return { translation: toTranslation(row), created: row.created === true };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

function firstRow<T>(result: pg.QueryResult<T & pg.QueryResultRow>): T {
  const [row] = result.rows;
  if (row === undefined) {
    throw new Error("the query returned no row");
  }
  return row;
}

function articleFields(row: Row) {
  return {
    id: row.id,
    type: row.type,
    subjectId: row.subject_id,
    status: row.status,
    publishDate: row.publish_date,
    updatedAt: isoString(row.updated_at),
    updatedBy: row.updated_by,
  };
}

function toTranslation(row: Row): Translation {
  return TranslationSchema.parse({
    locale: row.locale,
    title: row.title,
    body: row.body,
    updatedAt: isoString(row.updated_at),
    updatedBy: row.updated_by,
  });
}

function isoString(value: unknown): unknown {
  return value instanceof Date ? value.toISOString() : value;
}
