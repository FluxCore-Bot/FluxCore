import { DiscordAPIError, RESTJSONErrorCodes, type Client } from "discord.js";
import { logger } from "@fluxcore/utils";
import { loadLogConfigs } from "../logging/config.js";
import { formatTempbanLiftFailed } from "../logging/formatter.js";
import { createLogEntry } from "../logging/persistence.js";
import { sendLogEmbed, type LogGuild } from "../logging/sender.js";
import {
  getExpiredTempbans,
  deactivateModCase,
  getModSettings,
  recordUnbanFailure,
} from "./persistence.js";
import {
  MAX_UNBAN_ATTEMPTS,
  TEMPBAN_CHECK_INTERVAL_MS,
  UNBAN_RETRY_BASE_MS,
  UNBAN_RETRY_MAX_MS,
} from "./constants.js";
import type { ModCase } from "./types.js";

/** The parts of a discord.js Client needed to lift tempbans. */
interface TempbanClient {
  guilds: {
    fetch(guildId: string): Promise<
      LogGuild & { members: { unban(userId: string, reason?: string): Promise<unknown> } }
    >;
  };
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null;

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

export async function checkExpiredTempbans(client: TempbanClient): Promise<void> {
  const expired = await getExpiredTempbans();
  for (const modCase of expired) {
    try {
      await liftTempban(client, modCase);
    } catch (error) {
      // The case is still active, so the next check picks it up again.
      logger.error(`Failed to process expired tempban case #${modCase.number} in ${modCase.guildId}`, toError(error));
    }
  }
}

async function liftTempban(client: TempbanClient, modCase: ModCase): Promise<void> {
  let guild: LogGuild | null = null;
  try {
    const fetched = await client.guilds.fetch(modCase.guildId);
    guild = fetched;
    await fetched.members.unban(modCase.targetId, "Tempban expired");
  } catch (error) {
    const alreadyLifted =
      error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownBan;
    if (!alreadyLifted) {
      await handleUnbanFailure(guild, modCase, toError(error));
      return;
    }
  }
  await deactivateModCase(modCase.id);
  logger.debug(`Tempban on ${modCase.targetId} in ${modCase.guildId} is lifted`);
}

async function handleUnbanFailure(
  guild: LogGuild | null,
  modCase: ModCase,
  error: Error,
): Promise<void> {
  const attempts = modCase.unbanAttempts + 1;
  const givingUp = attempts >= MAX_UNBAN_ATTEMPTS;
  const delay = Math.min(UNBAN_RETRY_BASE_MS * 2 ** modCase.unbanAttempts, UNBAN_RETRY_MAX_MS);

  logger.error(
    `Failed to unban ${modCase.targetId} in ${modCase.guildId} ` +
      `(attempt ${attempts} of ${MAX_UNBAN_ATTEMPTS}${givingUp ? ", giving up" : ""})`,
    error,
  );

  const recorded = await recordUnbanFailure(modCase, {
    error: error.message,
    retryAt: givingUp ? null : new Date(Date.now() + delay),
  });
  if (recorded && givingUp) await reportGivingUp(guild, modCase, attempts, error.message);
}

/** Tell staff that a member is still banned and needs unbanning by hand. */
async function reportGivingUp(
  guild: LogGuild | null,
  modCase: ModCase,
  attempts: number,
  error: string,
): Promise<void> {
  await createLogEntry({
    guildId: modCase.guildId,
    category: "moderation",
    eventType: "modTempbanLiftFailed",
    targetId: modCase.targetId,
    content: { caseId: modCase.number, attempts, error },
  });
  if (!guild) return;

  // Read from the database: the cached config misses changes made in the dashboard.
  const [logConfigs, settings] = await Promise.all([
    loadLogConfigs(modCase.guildId),
    getModSettings(modCase.guildId),
  ]);
  const logConfig = logConfigs.find((c) => c.category === "moderation" && c.enabled);
  const channelIds = new Set([logConfig?.channelId, settings.modLogChannelId]);
  const embed = formatTempbanLiftFailed(modCase, attempts, error);
  for (const channelId of channelIds) {
    if (channelId) await sendLogEmbed(guild, channelId, embed);
  }
}

export function startTempbanScheduler(client: Client): void {
  // Run immediately on startup
  checkExpiredTempbans(client).catch((err: unknown) =>
    logger.error("Tempban check failed", err instanceof Error ? err : new Error(String(err)))
  );

  schedulerTimer = setInterval(() => {
    checkExpiredTempbans(client).catch((err: unknown) =>
      logger.error("Tempban check failed", err instanceof Error ? err : new Error(String(err)))
    );
  }, TEMPBAN_CHECK_INTERVAL_MS);
  (schedulerTimer as unknown as { unref: () => void }).unref();
}

export function stopTempbanScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
