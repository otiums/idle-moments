import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { container, type DependencyContainer } from "tsyringe";
import { createApp } from "../app.js";
import type { Config } from "../Config/config.js";
import { JWKS } from "../Auth/TokenVerifier.js";
import { DB_POOL } from "../DB/pool.js";
import { registerAllModules } from "../IoC/registerAllModules.js";
import { TEST_AUTH0_AUDIENCE, TEST_AUTH0_DOMAIN, testJwks } from "./tokens.js";

export const testConfig: Config = {
  nodeEnv: "test",
  port: 0,
  appVersion: "test",
  // Never connected to unless a test passes its own database.
  databaseUrl: "postgresql://unused:unused@127.0.0.1:9/unused",
  auth0Domain: TEST_AUTH0_DOMAIN,
  auth0Audience: TEST_AUTH0_AUDIENCE,
};

export interface TestServer {
  readonly baseUrl: string;
  close(): Promise<void>;
}

/**
 * Starts the whole application on a free local port, in a container of its own.
 * `replace` can swap registrations, for example the fetch used for Spotify.
 */
export async function startTestServer(
  overrides: Partial<Config> = {},
  replace: (container: DependencyContainer) => void = () => undefined,
): Promise<TestServer> {
  const testContainer = container.createChildContainer();
  registerAllModules(testContainer, { ...testConfig, ...overrides });
  // Tokens signed by TestSupport/tokens.ts, never Auth0's keys.
  testContainer.register(JWKS, { useValue: testJwks });
  replace(testContainer);

  const server = createApp(testContainer).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${String(port)}`,
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
      await testContainer.resolve(DB_POOL).end();
    },
  };
}
