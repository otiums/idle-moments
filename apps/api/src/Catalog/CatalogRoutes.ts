import type { Router } from "express";
import { inject, injectable } from "tsyringe";
import { z } from "zod";
import { principalOf } from "../Auth/principal.js";
import { requireAuth } from "../Auth/requireAuth.js";
import { TokenVerifier } from "../Auth/TokenVerifier.js";
import { parseRequest, sendNotFound, sendWriteError } from "../http.js";
import type { HttpRoutes } from "../IoC/httpRoutes.js";
import { log } from "../log.js";
import { CatalogRepository, type CatalogItem, type EmbedChange } from "./CatalogRepository.js";
import { CATALOG_TABLES, type CatalogTable } from "./catalogTables.js";
import { SpotifyOEmbed } from "./SpotifyOEmbed.js";

const IdSchema = z.uuid();

/**
 * The editor's routes for artists, albums and songs, drafts included:
 * GET and POST /v1/editor/<table>, GET and PATCH /v1/editor/<table>/:id.
 * Reading needs articles:read, writing articles:write. No deletion in v1.
 */
@injectable()
export class CatalogRoutes implements HttpRoutes {
  constructor(
    @inject(TokenVerifier) private readonly verifier: TokenVerifier,
    @inject(CatalogRepository) private readonly repository: CatalogRepository,
    @inject(SpotifyOEmbed) private readonly spotify: SpotifyOEmbed,
  ) {}

  register(router: Router): void {
    for (const table of CATALOG_TABLES) {
      this.registerTable(router, table);
    }
  }

  private registerTable(router: Router, table: CatalogTable): void {
    const base = `/v1/editor/${table.table}`;
    const canRead = requireAuth(this.verifier, "articles:read");
    const canWrite = requireAuth(this.verifier, "articles:write");

    router.get(base, canRead, async (request, response) => {
      const filters = parseRequest(table.filterSchema, request.query, response);
      if (filters === undefined) {
        return;
      }
      response.json(await this.repository.list(table, filters));
    });

    router.post(base, canWrite, async (request, response) => {
      const input = parseRequest(table.inputSchema, request.body, response);
      if (input === undefined) {
        return;
      }
      const embed = await this.embedFor(table, input.spotifyId as string | null);
      const created = await this.repository.create(table, input, embed, principalOf(response).sub);
      if (!created.ok) {
        sendWriteError(response, created.error);
        return;
      }
      response.status(201).location(`${base}/${created.value.id}`).json(created.value);
    });

    router.get(`${base}/:id`, canRead, async (request, response) => {
      const item = await this.find(table, request.params.id);
      if (item === undefined) {
        sendNotFound(response, table.noun);
        return;
      }
      response.json(item);
    });

    router.patch(`${base}/:id`, canWrite, async (request, response) => {
      const patch = parseRequest(table.patchSchema, request.body, response);
      if (patch === undefined) {
        return;
      }
      const current = await this.find(table, request.params.id);
      if (current === undefined) {
        sendNotFound(response, table.noun);
        return;
      }
      const embed = await this.embedFor(
        table,
        patch.spotifyId as string | null | undefined,
        current,
      );
      const updated = await this.repository.update(
        table,
        current.id,
        patch,
        embed,
        principalOf(response).sub,
      );
      if (!updated.ok) {
        sendWriteError(response, updated.error);
      } else if (updated.value === undefined) {
        sendNotFound(response, table.noun);
      } else {
        response.json(updated.value);
      }
    });
  }

  /** An item by the `:id` of the route; a malformed ID finds nothing. */
  private async find(table: CatalogTable, id: unknown): Promise<CatalogItem | undefined> {
    const parsed = IdSchema.safeParse(id);
    return parsed.success ? this.repository.get(table, parsed.data) : undefined;
  }

  /**
   * Resolves Spotify's title and cover when the Spotify ID is new, changed, or
   * was never resolved. If Spotify does not answer, the item is saved anyway
   * without them, and the next save tries again (SPEC section 3).
   */
  private async embedFor(
    table: CatalogTable,
    spotifyId: string | null | undefined,
    current?: CatalogItem,
  ): Promise<EmbedChange> {
    const target = spotifyId === undefined ? (current?.spotifyId ?? null) : spotifyId;
    if (target === null) {
      return { kind: "set", title: null, thumbnailUrl: null, checkedAt: null };
    }
    const unchanged = current?.spotifyId === target && current.spotify.checkedAt !== null;
    if (unchanged) {
      return { kind: "keep" };
    }
    const resolved = await this.spotify.resolve(table.spotifyKind, target);
    if (!resolved.ok) {
      log("WARNING", "Spotify oEmbed unavailable; saving without it", {
        table: table.table,
        spotifyId: target,
        reason: resolved.error,
      });
      return { kind: "set", title: null, thumbnailUrl: null, checkedAt: null };
    }
    return { kind: "set", ...resolved.value, checkedAt: new Date() };
  }
}
