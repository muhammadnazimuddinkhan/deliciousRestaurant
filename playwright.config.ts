import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: require.resolve("./tests/e2e/global-setup.ts"),
  timeout: 90000,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
});
