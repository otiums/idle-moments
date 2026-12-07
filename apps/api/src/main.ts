// Must load before tsyringe and any decorated class.
import "reflect-metadata";
import { container } from "tsyringe";
import { createApp } from "./app.js";
import { loadConfig } from "./Config/config.js";
import { DB_POOL } from "./DB/pool.js";
import { registerAllModules } from "./IoC/registerAllModules.js";
import { log } from "./log.js";

function main(): void {
  const config = loadConfig(process.env);
  if (!config.ok) {
    log("ERROR", "Invalid configuration", { issues: config.error.issues });
    process.exitCode = 1;
    return;
  }

  registerAllModules(container, config.value);
  const { port, appVersion } = config.value;

  const server = createApp(container).listen(port, (error) => {
    if (error) {
      log("ERROR", "Could not start the server", { error: error.message });
      process.exitCode = 1;
      return;
    }
    log("INFO", "Listening", { port, version: appVersion });
  });

  // Cloud Run sends SIGTERM before it stops an instance.
  process.once("SIGTERM", () => {
    log("INFO", "SIGTERM received, closing the server");
    server.close(() => {
      void container.resolve(DB_POOL).end();
    });
  });
}

main();
