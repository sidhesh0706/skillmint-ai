import { defineConfig } from "@playwright/test";

const baseURL = process.env.SKILLMINT_TEST_URL ?? "http://127.0.0.1:3042";

export default defineConfig({
  testDir: "./tests/browser",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    reducedMotion: "reduce",
  },
  webServer: process.env.SKILLMINT_TEST_URL ? undefined : {
    command: "npm run start -- -p 3042",
    url: baseURL,
    timeout: 30_000,
  },
});
