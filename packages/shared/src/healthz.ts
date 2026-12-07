import { z } from "zod";

/** Body of `GET /healthz`. */
export const HealthzResponseSchema = z.object({
  status: z.literal("ok"),
  /** The build that is running: a commit SHA in deployed images, "dev" locally. */
  version: z.string().min(1),
});

export type HealthzResponse = z.infer<typeof HealthzResponseSchema>;
