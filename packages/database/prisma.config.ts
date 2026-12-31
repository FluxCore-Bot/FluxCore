import "dotenv/config";
import { readFileSync } from "node:fs";
import { defineConfig } from "prisma/config";

/**
 * Migrations run before the app does, so they cannot rely on @fluxcore/config
 * to build the URL from the pieces production provides. Keep the two in step.
 */
function databaseUrl(): string {
  const { DATABASE_URL, POSTGRES_PASSWORD_FILE, POSTGRES_HOST, POSTGRES_DB, POSTGRES_USER } = process.env;
  if (DATABASE_URL) return DATABASE_URL;
  const password =
    process.env.POSTGRES_PASSWORD ||
    (POSTGRES_PASSWORD_FILE ? readFileSync(POSTGRES_PASSWORD_FILE, "utf8").trimEnd() : "");
  // Empty lets `prisma generate` run without a database (e.g. during Docker build).
  if (!password) return "";
  return `postgresql://${POSTGRES_USER || "fluxcore"}:${encodeURIComponent(password)}@${POSTGRES_HOST || "postgres"}:5432/${POSTGRES_DB || "fluxcore"}`;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: databaseUrl(),
  },
});
