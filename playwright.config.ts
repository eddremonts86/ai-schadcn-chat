import { defineConfig } from "@playwright/test";

// Browsers come from the shared Playwright server in actives/.infra (ws://127.0.0.1:3340/, same
// version as @playwright/test here). CI, or PW_LOCAL_BROWSERS=1, launches local browsers instead.
const sharedBrowsers =
  process.env.CI || process.env.PW_LOCAL_BROWSERS === "1"
    ? undefined
    : {
        wsEndpoint: process.env.PW_WS_ENDPOINT ?? "ws://127.0.0.1:3340/",
        exposeNetwork: "<loopback>",
      };

export default defineConfig({
  // Remote browsers fetch Vite's unbundled dev modules through the server's tunnel: pages load about
  // twice as slowly (1.9 s vs 0.9 s measured), so assertions get three times Playwright's 5 s default.
  expect: { timeout: sharedBrowsers ? 15_000 : 5_000 },
  testDir: "tests/e2e",
  timeout: 30_000,
  use: {
    connectOptions: sharedBrowsers,
    baseURL: "http://localhost:5173",
    headless: true,
  },
  webServer: {
    command: "pnpm demo",
    url: "http://localhost:5173",
    // The replies are simulated, but without a key the chat never sends the request.
    env: { VITE_MINIMAX_API_KEY: "test" },
    reuseExistingServer: !process.env.CI,
  },
  reporter: "list",
});
