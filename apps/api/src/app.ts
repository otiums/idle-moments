import type { ErrorResponse } from "@idle-moments/shared";
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from "express";
import type { DependencyContainer } from "tsyringe";
import { HTTP_ROUTES } from "./IoC/httpRoutes.js";
import { log } from "./log.js";

const notFound: RequestHandler = (_request, response) => {
  const body: ErrorResponse = { error: { code: "not_found", message: "Route not found" } };
  response.status(404).json(body);
};

const unexpectedError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  // The JSON body parser rejects bodies that are not JSON or are too large.
  if (isBodyError(error)) {
    const body: ErrorResponse = {
      error: {
        code: error.status === 413 ? "too_large" : "invalid_json",
        message:
          error.status === 413 ? "The request body is too large" : "The body is not valid JSON",
      },
    };
    response.status(error.status).json(body);
    return;
  }
  log("ERROR", "Unhandled error", {
    error: error instanceof Error ? (error.stack ?? error.message) : String(error),
  });
  const body: ErrorResponse = { error: { code: "internal", message: "Internal error" } };
  response.status(500).json(body);
};

function isBodyError(error: unknown): error is { status: 400 | 413; type: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    (error.type === "entity.parse.failed" || error.type === "entity.too.large")
  );
}

/** Builds the Express application from the routes registered in the container. */
export function createApp(container: DependencyContainer): Express {
  const app = express();
  app.disable("x-powered-by");
  // Stories are Markdown text: 256 kB is far more than any article needs.
  app.use(express.json({ limit: "256kb" }));

  const router = express.Router();
  for (const routes of container.resolveAll(HTTP_ROUTES)) {
    routes.register(router);
  }
  app.use(router);

  app.use(notFound);
  app.use(unexpectedError);
  return app;
}
