import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  timeout: 45000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5195",
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    },
  },
  webServer: [
    {
      command: "npm run dev:demo -- --port 5195 --strictPort --bypass-lock",
      url: "http://127.0.0.1:5195",
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --port 5196 --strictPort --bypass-lock",
      url: "http://127.0.0.1:5196",
      reuseExistingServer: false,
    },
  ],
});
