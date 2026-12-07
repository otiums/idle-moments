import type { ErrorResponse } from "@idle-moments/shared";
import type { Response } from "express";
import type { z } from "zod";
import type { WriteError } from "./DB/errors.js";

type Issues = NonNullable<ErrorResponse["error"]["issues"]>;

export function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
  issues?: Issues,
): void {
  const body: ErrorResponse = { error: { code, message, ...(issues ? { issues } : {}) } };
  response.status(status).json(body);
}

export function sendNotFound(response: Response, what: string): void {
  sendError(response, 404, "not_found", `No such ${what}`);
}

/**
 * Validates a part of the request. On failure it answers 400 with every issue
 * and returns undefined, so handlers stop there.
 */
export function parseRequest<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  response: Response,
): z.infer<Schema> | undefined {
  const parsed = schema.safeParse(value);
  if (parsed.success) {
    return parsed.data;
  }
  sendError(
    response,
    400,
    "invalid_request",
    "The request is not valid",
    parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  );
  return undefined;
}

/** Answers a write the database refused for an expected reason. */
export function sendWriteError(response: Response, error: WriteError): void {
  const issues = [{ path: error.field, message: error.message }];
  if (error.kind === "conflict") {
    sendError(response, 409, "conflict", "The request conflicts with existing data", issues);
  } else {
    sendError(
      response,
      400,
      "invalid_reference",
      "The request refers to something that does not exist",
      issues,
    );
  }
}
