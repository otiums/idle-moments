import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { container } from "tsyringe";
import { createApp } from "../app.js";
import type { Config } from "../Config/config.js";
import { DB_POOL } from "../DB/pool.js";
import { registerAllModules } from "../IoC/registerAllModules.js";

export const testConfig: Config = {
  nodeEnv: "test",
  port: 0,
  appVersion: "test",
  // Never connected to unless a test passes its own database.
  databaseUrl: "postgresql://unused:unused@127.0.0.1:9/unused",
};

export interface TestServer {
  readonly baseUrl: string;
  close(): Promise<void>;
}

/** Starts the whole application on a free local port, in a container of its own. */
export async function startTestServer(overrides: Partial<Config> = {}): Promise<TestServer> {
  const testContainer = container.createChildContainer();
  registerAllModules(testContainer, { ...testConfig, ...overrides });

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
