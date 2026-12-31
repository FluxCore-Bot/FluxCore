import { createHmac, randomBytes } from "node:crypto";
import dotenv from "dotenv";
import { resolveSecretFiles } from "./secret-files.js";

// In a monorepo, turbo runs each package from its own directory (e.g. apps/bot/).
// Search for .env at both the local dir and the workspace root (2 levels up).
dotenv.config({ path: [".env", "../../.env", "../../.env.dev"] });

export { resolveSecretFiles } from "./secret-files.js";

export interface Config {
  token: string;
  clientId: string;
  guildId: string | undefined;
  logLevel: "debug" | "info" | "warn" | "error";
  dashboardPort: number;
  dashboardClientSecret: string | undefined;
  dashboardCallbackUrl: string;
  dashboardSessionSecret: string;
  dashboardPublicUrl: string;
  botSyncPort: number;
  botSyncSecret: string;
  botSyncUrl: string | undefined;
  /** Public address of the documentation site, if it is hosted anywhere. */
  docsUrl: string | undefined;
}

function loadConfig(): Config {
  // Resolve any Docker-style *_FILE secret references first so the rest of
  // loadConfig() can read process.env normally.
  resolveSecretFiles([
    "DISCORD_TOKEN",
    "DASHBOARD_CLIENT_SECRET",
    "DASHBOARD_SESSION_SECRET",
    "BOT_SYNC_SECRET",
    "POSTGRES_PASSWORD",
    "DATABASE_URL",
  ]);

  // If DATABASE_URL is not set but POSTGRES_PASSWORD is (Docker secrets path),
  // build it from the standard pieces.
  if (!process.env.DATABASE_URL && process.env.POSTGRES_PASSWORD) {
    const host = process.env.POSTGRES_HOST || "postgres";
    const db = process.env.POSTGRES_DB || "fluxcore";
    const user = process.env.POSTGRES_USER || "fluxcore";
    process.env.DATABASE_URL = `postgresql://${user}:${encodeURIComponent(process.env.POSTGRES_PASSWORD)}@${host}:5432/${db}`;
  }

  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID;
  const guildId = process.env.GUILD_ID || undefined;
  const validLevels: Config["logLevel"][] = ["debug", "info", "warn", "error"];
  const rawLogLevel = process.env.LOG_LEVEL || "info";
  if (!validLevels.includes(rawLogLevel as Config["logLevel"])) {
    throw new Error(
      `Invalid LOG_LEVEL: "${rawLogLevel}". Must be one of: ${validLevels.join(", ")}`,
    );
  }
  const logLevel = rawLogLevel as Config["logLevel"];

  if (!token) {
    throw new Error("Missing required environment variable: DISCORD_TOKEN");
  }
  if (!clientId) {
    throw new Error("Missing required environment variable: CLIENT_ID");
  }

  const isProduction = process.env.NODE_ENV === "production";
  const dashboardPort = Number(process.env.DASHBOARD_PORT) || 3000;
  const dashboardClientSecret = process.env.DASHBOARD_CLIENT_SECRET || undefined;
  const dashboardCallbackUrl = process.env.DASHBOARD_CALLBACK_URL || "";
  const dashboardSessionSecret = process.env.DASHBOARD_SESSION_SECRET;
  let resolvedSessionSecret: string;
  if (dashboardSessionSecret && dashboardSessionSecret.length >= 32) {
    resolvedSessionSecret = dashboardSessionSecret;
  } else if (isProduction) {
    throw new Error(
      "DASHBOARD_SESSION_SECRET is required in production and must be at least 32 characters. " +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  } else {
    resolvedSessionSecret = randomBytes(32).toString("hex");
    console.warn(
      "[config] DASHBOARD_SESSION_SECRET not set — generated an ephemeral secret for development. " +
        "All sessions will be invalidated on restart.",
    );
  }

  const rawPublicUrl = process.env.DASHBOARD_PUBLIC_URL;
  let dashboardPublicUrl: string;
  if (rawPublicUrl) {
    let parsed: URL;
    try {
      parsed = new URL(rawPublicUrl);
    } catch {
      throw new Error(
        `Invalid DASHBOARD_PUBLIC_URL: "${rawPublicUrl}" is not a valid URL`,
      );
    }
    if (isProduction && parsed.protocol !== "https:") {
      throw new Error(
        "DASHBOARD_PUBLIC_URL must use https:// in production",
      );
    }
    // Strip trailing slash for predictable concatenation
    dashboardPublicUrl = rawPublicUrl.replace(/\/$/, "");
  } else if (isProduction) {
    throw new Error(
      "DASHBOARD_PUBLIC_URL is required in production (e.g. https://dashboard.example.com)",
    );
  } else {
    dashboardPublicUrl = `http://localhost:${dashboardPort}`;
  }

  const botSyncPort = Number(process.env.BOT_SYNC_PORT) || 3001;
  const isProd = process.env.NODE_ENV === "production";
  const rawBotSyncSecret = process.env.BOT_SYNC_SECRET;
  if (isProd) {
    if (!rawBotSyncSecret) {
      throw new Error(
        "BOT_SYNC_SECRET is required in production. Generate with: openssl rand -hex 32",
      );
    }
    if (rawBotSyncSecret.length < 32) {
      throw new Error(
        "BOT_SYNC_SECRET must be at least 32 characters in production",
      );
    }
  }
  // In development both processes must arrive at the same secret on their own,
  // or the bot would refuse everything the dashboard asks of it.
  const botSyncSecret =
    rawBotSyncSecret || createHmac("sha256", token).update("bot-sync").digest("hex");
  const botSyncUrl = process.env.BOT_SYNC_URL || undefined;

  const rawDocsUrl = process.env.DOCS_URL;
  if (rawDocsUrl && !/^https?:$/.test(URL.canParse(rawDocsUrl) ? new URL(rawDocsUrl).protocol : "")) {
    throw new Error(`Invalid DOCS_URL: "${rawDocsUrl}" is not an http(s) URL`);
  }
  const docsUrl = rawDocsUrl ? rawDocsUrl.replace(/\/$/, "") : undefined;

  return {
    token,
    clientId,
    guildId,
    logLevel,
    dashboardPort,
    dashboardClientSecret,
    dashboardCallbackUrl,
    dashboardSessionSecret: resolvedSessionSecret,
    dashboardPublicUrl,
    botSyncPort,
    botSyncSecret,
    botSyncUrl,
    docsUrl,
  };
}

export const config = loadConfig();
