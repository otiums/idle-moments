import { createRemoteJWKSet } from "jose";
import type { DependencyContainer } from "tsyringe";
import { MeRoutes } from "../Auth/MeRoutes.js";
import { JWKS, TokenVerifier } from "../Auth/TokenVerifier.js";
import type { Config } from "../Config/config.js";
import { HTTP_ROUTES } from "./httpRoutes.js";

export function registerAuthModule(container: DependencyContainer, config: Config): void {
  // Fetched on the first verification and cached; refreshed when Auth0 rotates its keys.
  container.register(JWKS, {
    useValue: createRemoteJWKSet(new URL(`https://${config.auth0Domain}/.well-known/jwks.json`)),
  });
  container.registerSingleton(TokenVerifier);
  container.register(HTTP_ROUTES, { useClass: MeRoutes });
}
