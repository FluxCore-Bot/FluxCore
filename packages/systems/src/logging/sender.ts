import type { EmbedBuilder } from "discord.js";
import { ChannelType } from "discord.js";
import { logger } from "@fluxcore/utils";

/** The parts of a discord.js Guild needed to post a log embed. */
export interface LogGuild {
  id: string;
  channels: {
    cache: {
      get(channelId: string):
        | { type: ChannelType; send?: (payload: { embeds: EmbedBuilder[] }) => Promise<unknown> }
        | undefined;
    };
  };
}

/**
 * Safely send a log embed to a log channel.
 * Silently handles channel not found, wrong type, or permission errors.
 */
export async function sendLogEmbed(
  guild: LogGuild,
  channelId: string,
  embed: EmbedBuilder,
): Promise<void> {
  try {
    const channel = guild.channels.cache.get(channelId);
    if (!channel) return;
    if (channel.type !== ChannelType.GuildText) return;

    await channel.send?.({ embeds: [embed] });
  } catch (error) {
    // Silently ignore permission errors / unknown channels — log at debug level
    logger.debug(
      `Failed to send log embed to channel ${channelId} in guild ${guild.id}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
