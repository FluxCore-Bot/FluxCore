import { EmbedBuilder } from "discord.js";
import { logger } from "@fluxcore/utils";
import { getLogConfig } from "../logging/config.js";
import { LOG_COLORS } from "../logging/constants.js";
import { createLogEntry } from "../logging/persistence.js";
import type { LogEventType } from "../logging/types.js";
import { sendLogEmbed, type LogGuild } from "../logging/sender.js";
import { getModSettings } from "./persistence.js";
import type { ModAction } from "./types.js";

/** A moderation action to announce. Notes are private to staff, so they cannot be. */
export interface ModLogEntry {
  action: Exclude<ModAction, "note">;
  targetId: string;
  moderatorId: string;
  reason: string | null;
  expiresAt?: Date | null;
  /** "Case #12" or "Warning #3": where to look the action up. */
  reference: string;
}

const TITLES: Record<ModLogEntry["action"], string> = {
  ban: "Member Banned",
  tempban: "Member Temporarily Banned",
  softban: "Member Softbanned",
  kick: "Member Kicked",
  timeout: "Member Timed Out",
  warn: "Member Warned",
};

const EVENT_TYPES: Record<ModLogEntry["action"], LogEventType> = {
  ban: "modBan",
  tempban: "modTempban",
  softban: "modSoftban",
  kick: "modKick",
  timeout: "modTimeout",
  warn: "modWarn",
};

/**
 * Post an action to the server's Mod Log Channel and Moderation event log.
 *
 * Never throws: the punishment has already happened by the time this runs, so
 * a logging problem must not make the command report failure.
 */
export async function postToModLog(guild: LogGuild, entry: ModLogEntry): Promise<void> {
  try {
    const [{ modLogChannelId }, logConfig] = await Promise.all([
      getModSettings(guild.id),
      getLogConfig(guild.id, "moderation"),
    ]);
    // The Event Logs page has its own Moderation category. A server may use
    // either, or point both at one channel, which should then get one message.
    const channelIds = new Set([modLogChannelId]);
    if (logConfig?.enabled) {
      channelIds.add(logConfig.channelId);
      await createLogEntry({
        guildId: guild.id,
        category: "moderation",
        eventType: EVENT_TYPES[entry.action],
        targetId: entry.targetId,
        executorId: entry.moderatorId,
        content: { reason: entry.reason, reference: entry.reference },
      });
    }

    const embed = new EmbedBuilder()
      .setColor(LOG_COLORS.moderation)
      .setTitle(TITLES[entry.action])
      .addFields(
        { name: "Member", value: `<@${entry.targetId}>`, inline: true },
        { name: "Moderator", value: `<@${entry.moderatorId}>`, inline: true },
        { name: "Reason", value: (entry.reason || "No reason provided").slice(0, 1024) },
      )
      .setFooter({ text: `${entry.reference} \u2022 User ID: ${entry.targetId}` })
      .setTimestamp();
    if (entry.expiresAt) {
      const seconds = Math.floor(entry.expiresAt.getTime() / 1000);
      embed.addFields({ name: "Expires", value: `<t:${seconds}:f> (<t:${seconds}:R>)` });
    }
    for (const channelId of channelIds) {
      if (channelId) await sendLogEmbed(guild, channelId, embed);
    }
  } catch (error) {
    logger.error(
      `Failed to post ${entry.action} to the mod log in ${guild.id}`,
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}
