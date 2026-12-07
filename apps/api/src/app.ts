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
  log("ERROR", "Unhandled error", {
    error: error instanceof Error ? (error.stack ?? error.message) : String(error),
  });
  const body: ErrorResponse = { error: { code: "internal", message: "Internal error" } };
  response.status(500).json(body);
};

/** Builds the Express application from the routes registered in the container. */
export function createApp(container: DependencyContainer): Express {
  const app = express();
  app.disable("x-powered-by");

  const router = express.Router();
  for (const routes of container.resolveAll(HTTP_ROUTES)) {
    routes.register(router);
  }
  app.use(router);

  app.use(notFound);
  app.use(unexpectedError);
  return app;
}
