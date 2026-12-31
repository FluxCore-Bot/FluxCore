/** Everything production insists on, so a test can leave out just the part it is about. */
export const PRODUCTION_ENV = {
  NODE_ENV: "production",
  DISCORD_TOKEN: "test-token",
  CLIENT_ID: "test-client-id",
  DASHBOARD_SESSION_SECRET: "s".repeat(64),
  DASHBOARD_PUBLIC_URL: "https://dash.example.com",
  BOT_SYNC_SECRET: "b".repeat(64),
};
