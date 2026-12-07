import { ArticleCreateSchema, LocaleSchema, TranslationInputSchema } from "@idle-moments/shared";
import type { Router } from "express";
import { inject, injectable } from "tsyringe";
import { z } from "zod";
import { principalOf } from "../Auth/principal.js";
import { requireAuth } from "../Auth/requireAuth.js";
import { TokenVerifier } from "../Auth/TokenVerifier.js";
import { parseRequest, sendError, sendNotFound, sendWriteError } from "../http.js";
import type { HttpRoutes } from "../IoC/httpRoutes.js";
import { ArticleRepository } from "./ArticleRepository.js";

const IdSchema = z.uuid();

/**
 * The editor's routes for articles, drafts included. Status and publish date
 * are managed in step 4 (publishing).
 */
@injectable()
export class ArticleRoutes implements HttpRoutes {
  constructor(
    @inject(TokenVerifier) private readonly verifier: TokenVerifier,
    @inject(ArticleRepository) private readonly repository: ArticleRepository,
  ) {}

  register(router: Router): void {
    const base = "/v1/editor/articles";
    const canRead = requireAuth(this.verifier, "articles:read");
    const canWrite = requireAuth(this.verifier, "articles:write");

    router.get(base, canRead, async (_request, response) => {
      response.json(await this.repository.list());
    });

    router.post(base, canWrite, async (request, response) => {
      const input = parseRequest(ArticleCreateSchema, request.body, response);
      if (input === undefined) {
        return;
      }
      const created = await this.repository.create(input, principalOf(response).sub);
      if (!created.ok) {
        sendWriteError(response, created.error);
        return;
      }
      response.status(201).location(`${base}/${created.value.id}`).json(created.value);
    });

    router.get(`${base}/:id`, canRead, async (request, response) => {
      const id = IdSchema.safeParse(request.params.id);
      const article = id.success ? await this.repository.get(id.data) : undefined;
      if (article === undefined) {
        sendNotFound(response, "article");
        return;
      }
      response.json(article);
    });

    router.put(`${base}/:id/translations/:locale`, canWrite, async (request, response) => {
      const id = IdSchema.safeParse(request.params.id);
      if (!id.success) {
        sendNotFound(response, "article");
        return;
      }
      const locale = LocaleSchema.safeParse(request.params.locale);
      if (!locale.success) {
        sendError(response, 400, "invalid_request", "The request is not valid", [
          { path: "locale", message: locale.error.issues[0]?.message ?? "invalid language tag" },
        ]);
        return;
      }
      const input = parseRequest(TranslationInputSchema, request.body, response);
      if (input === undefined) {
        return;
      }
      const written = await this.repository.putTranslation(
        id.data,
        locale.data,
        input,
        principalOf(response).sub,
      );
      if (written === undefined) {
        sendNotFound(response, "article");
        return;
      }
      response.status(written.created ? 201 : 200).json(written.translation);
    });
  }
}
