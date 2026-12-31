import { EmbedBuilder } from "discord.js";
import { logger } from "@fluxcore/utils";
import { LOG_COLORS } from "../logging/constants.js";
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

/**
 * Post an action to the server's Mod Log Channel, if one is set.
 *
 * Never throws: the punishment has already happened by the time this runs, so
 * a logging problem must not make the command report failure.
 */
export async function postToModLog(guild: LogGuild, entry: ModLogEntry): Promise<void> {
  try {
    const { modLogChannelId } = await getModSettings(guild.id);
    if (!modLogChannelId) return;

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
    await sendLogEmbed(guild, modLogChannelId, embed);
  } catch (error) {
    logger.error(
      `Failed to post ${entry.action} to the mod log in ${guild.id}`,
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}
