import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Client } from "discord.js";
import { config } from "@fluxcore/config";
import { logger } from "@fluxcore/utils";
import { applyInvalidation } from "@fluxcore/systems/actions/cacheSync";
import { runBotTask } from "@fluxcore/systems/bridge/run";
import type { BotTask } from "@fluxcore/systems/bridge/types";

const MAX_BODY_BYTES = 8 * 1024;

let server: Server | null = null;

function isAuthorized(req: IncomingMessage): boolean {
  const given = Buffer.from(String(req.headers["x-sync-secret"] ?? ""));
  const expected = Buffer.from(config.botSyncSecret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The request body, or null when it is too large. */
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString();
}

function reply(res: ServerResponse, status: number, body?: unknown): void {
  res.writeHead(status, body === undefined ? undefined : { "Content-Type": "application/json" });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function parseJson(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? { ...parsed } : null;
  } catch {
    return null;
  }
}

async function handle(client: Client, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const isTask = req.url === "/tasks";
  if (req.method !== "POST" || (!isTask && req.url !== "/cache/invalidate")) return reply(res, 404);
  if (!isAuthorized(req)) return reply(res, 401);

  const raw = await readBody(req);
  if (raw === null) {
    reply(res, 413);
    req.destroy();
    return;
  }
  const body = parseJson(raw);
  if (!body || typeof body.guildId !== "string" || !body.guildId) return reply(res, 400);

  if (isTask) {
    if (typeof body.type !== "string") return reply(res, 400);
    // Only the dashboard holds the secret, and it builds this from the BotTask
    // type after checking the user's permission. Unknown types are refused.
    return reply(res, 200, await runBotTask(client, body as unknown as BotTask));
  }

  await applyInvalidation(body.guildId, String(body.action ?? "reload"));
  logger.debug(`Cache sync (HTTP): reloaded guild ${body.guildId}`);
  reply(res, 200, { success: true });
}

export function startSyncServer(client: Client): void {
  if (server) return;

  server = createServer((req, res) => {
    handle(client, req, res).catch((error: unknown) => {
      logger.error("Sync server request failed", error instanceof Error ? error : new Error(String(error)));
      if (!res.headersSent) reply(res, 500);
    });
  });

  server.listen(config.botSyncPort, () => {
    logger.info(`Sync server listening on port ${config.botSyncPort}`);
  });

  server.on("error", (err) => {
    logger.error("Sync server error", err);
  });
}

export function stopSyncServer(): void {
  if (server) {
    server.close();
    server = null;
  }
}
