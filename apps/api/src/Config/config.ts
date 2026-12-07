import { err, ok, type Result } from "@idle-moments/shared";
import type { InjectionToken } from "tsyringe";
import { z } from "zod";

export interface Config {
  readonly nodeEnv: "development" | "test" | "production";
  readonly port: number;
  /** The build that is running: a commit SHA in deployed images, "dev" locally. */
  readonly appVersion: string;
  /** Connection string of the API's database role. */
  readonly databaseUrl: string;
  /** Host of the Auth0 tenant that issues the access tokens. */
  readonly auth0Domain: string;
  /** Audience the access tokens must be issued for. */
  readonly auth0Audience: string;
}

export const CONFIG: InjectionToken<Config> = Symbol("Config");

export interface ConfigError {
  readonly kind: "invalid-config";
  /** One line per invalid variable. Values are never included: some will be secrets. */
  readonly issues: readonly string[];
}

/** A Postgres connection string: postgres:// or postgresql://. */
export const PostgresUrlSchema = z.url({ protocol: /^postgres(ql)?$/ });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  APP_VERSION: z.string().trim().min(1).default("dev"),
  DATABASE_URL: PostgresUrlSchema,
  AUTH0_DOMAIN: z
    .string()
    .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "expected a host name such as tenant.eu.auth0.com"),
  AUTH0_AUDIENCE: z.url(),
});

/** Reads and validates the configuration from environment variables. */
export function loadConfig(
  env: Readonly<Record<string, string | undefined>>,
): Result<Config, ConfigError> {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    return err({
      kind: "invalid-config",
      issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    });
  }

  const values = parsed.data;
  return ok({
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    appVersion: values.APP_VERSION,
    databaseUrl: values.DATABASE_URL,
    auth0Domain: values.AUTH0_DOMAIN,
    auth0Audience: values.AUTH0_AUDIENCE,
  });
}
