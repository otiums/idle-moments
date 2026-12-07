import { z } from "zod";

/** Body of `GET /health`. */
export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  /** The build that is running: a commit SHA in deployed images, "dev" locally. */
  version: z.string().min(1),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
