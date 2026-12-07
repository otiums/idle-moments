import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // tsyringe needs the Reflect metadata polyfill before any decorated class loads.
    setupFiles: ["./src/TestSupport/setup.ts"],
  },
});
