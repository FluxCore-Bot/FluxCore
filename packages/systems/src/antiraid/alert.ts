import { EmbedBuilder } from "discord.js";
import { logger } from "@fluxcore/utils";
import { LOG_COLORS } from "../logging/constants.js";
import { sendLogEmbed, type LogGuild } from "../logging/sender.js";
import { getAntiRaidConfig } from "./config.js";
import { createRaidEvent } from "./persistence.js";
import type { RaidEventDetails, RaidEventType } from "./types.js";

const TITLES: Record<RaidEventType, string> = {
  join_spike: "Join Spike Detected",
  account_age: "New Account Blocked",
  nuke_attempt: "Mass Deletion Detected",
  lockdown: "Server Lockdown",
};

/** Post a security event to the Security page's log channel, if one is set. */
export async function postRaidAlert(
  guild: LogGuild,
  type: RaidEventType,
  details: RaidEventDetails,
): Promise<void> {
  const { logChannelId } = await getAntiRaidConfig(guild.id);
  if (!logChannelId) return;

  const embed = new EmbedBuilder().setColor(LOG_COLORS.moderation).setTitle(TITLES[type]).setTimestamp();
  const mention = (ids: string[]) => ids.map((id) => `<@${id}>`).join(", ").slice(0, 1024);
  if (details.userIds?.length) embed.addFields({ name: "Member", value: mention(details.userIds) });
  if (details.executorId) embed.addFields({ name: "Done by", value: mention([details.executorId]) });
  if (details.action) {
    const value = details.failed ? `${details.action} (failed: check the bot's role and permissions)` : details.action;
    embed.addFields({ name: "Action", value, inline: true });
  }
  if (details.reason) embed.addFields({ name: "Reason", value: details.reason.slice(0, 1024) });
  await sendLogEmbed(guild, logChannelId, embed);
}

/** Save a security event and announce it. The alert can fail; the record is what counts. */
export async function recordRaidEvent(
  guild: LogGuild,
  type: RaidEventType,
  details: RaidEventDetails,
): Promise<void> {
  await createRaidEvent(guild.id, type, details);
  try {
    await postRaidAlert(guild, type, details);
  } catch (error) {
    logger.error(
      `Failed to post a ${type} alert in ${guild.id}`,
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}
