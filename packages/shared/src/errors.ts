import { z } from "zod";

/** Body of every error response of the API. */
export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    /** For invalid requests: what is wrong, field by field. */
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
