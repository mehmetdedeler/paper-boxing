import { defineConfig } from "@playwright/test";
const base = process.env.GAME_URL;
export default defineConfig({
  testDir: "tests/e2e", timeout: 60_000, workers: 3, fullyParallel: true, reporter: "list",
  use: { baseURL: base ?? "http://localhost:8788", channel: "chrome", viewport: { width: 1280, height: 720 }, screenshot: "only-on-failure",
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--enable-gpu"] } },
  webServer: base ? undefined : { command: "npx vite build && PORT=8788 npx tsx server/index.ts", port: 8788, reuseExistingServer: false },
});
