import { z } from "zod";

/**
 * What a signed-in user may do. Access always depends on these, carried in the
 * Auth0 access token, never on role names (SPEC section 4.6).
 */
export const PERMISSIONS = [
  "articles:read",
  "articles:write",
  "articles:publish",
  "admin",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: unknown): value is Permission {
  return PERMISSIONS.includes(value as Permission);
}

/** Body of `GET /v1/me`: who the token belongs to and what it allows. */
export const MeResponseSchema = z.object({
  sub: z.string().min(1),
  permissions: z.array(z.enum(PERMISSIONS)),
});

export type MeResponse = z.infer<typeof MeResponseSchema>;
