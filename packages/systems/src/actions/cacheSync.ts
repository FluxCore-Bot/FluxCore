import { getPrisma } from "@fluxcore/database";
import { logger } from "@fluxcore/utils";
import { reloadGuild } from "./cache.js";
import { loadActionGuildSettings } from "./config.js";
import { reloadGuildTempVoiceConfig } from "../tempVoice/config.js";
import { invalidateAntiRaidCache } from "../antiraid/config.js";
import { invalidateLogConfigCache } from "../logging/config.js";

/**
 * Refresh one of the bot's in-memory copies. Both the HTTP notification and the
 * polling fallback come through here, so neither can miss a kind of reload.
 */
export async function applyInvalidation(guildId: string, action: string): Promise<void> {
  switch (action) {
    case "reloadTempVoice":
      return reloadGuildTempVoiceConfig(guildId);
    case "reloadAntiRaid":
      return invalidateAntiRaidCache(guildId);
    case "reloadLogging":
      return invalidateLogConfigCache(guildId);
    case "reloadSettings":
      return loadActionGuildSettings();
    default:
      await reloadGuild(guildId);
  }
}

const POLL_INTERVAL_MS = 10_000;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastCheckedId = 0;

async function pollInvalidations(): Promise<void> {
  try {
    const prisma = getPrisma();
    const records = await prisma.actionCacheInvalidation.findMany({
      where: { id: { gt: lastCheckedId } },
      orderBy: { id: "asc" },
    });

    if (records.length === 0) return;

    // Several saves in one interval only need one reload each.
    const pending = new Map<string, { guildId: string; action: string }>();
    for (const { id, guildId, action } of records) {
      pending.set(`${guildId}:${action}`, { guildId, action });
      lastCheckedId = id;
    }

    const results = await Promise.allSettled(
      Array.from(pending.values(), ({ guildId, action }) => applyInvalidation(guildId, action)),
    );
    for (const result of results) {
      if (result.status === "rejected") logger.error("Cache reload failed", result.reason);
    }
    logger.debug(`Cache sync: applied ${pending.size} reload(s) from ${records.length} invalidation(s)`);

    // Clean up old invalidation records (older than 1 hour)
    const cutoff = new Date(Date.now() - 60 * 60 * 1000);
    await prisma.actionCacheInvalidation.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
  } catch (error) {
    logger.error(
      "Cache sync poll failed",
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}

export async function startCacheSyncPolling(): Promise<void> {
  if (pollTimer) return;
  try {
    const prisma = getPrisma();
    const result = await prisma.actionCacheInvalidation.aggregate({
      _max: { id: true },
    });
    lastCheckedId = result._max.id ?? 0;
    pollTimer = setInterval(pollInvalidations, POLL_INTERVAL_MS);
    logger.info("Started action cache sync polling");
  } catch (err) {
    logger.error(
      "Failed to initialize cache sync polling",
      err instanceof Error ? err : new Error(String(err)),
    );
  }
}

export function stopCacheSyncPolling(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}
