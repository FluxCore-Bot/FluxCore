import type { GuildEmoji } from "discord.js";
import { getLogConfig } from "@fluxcore/systems/logging/config";
import { formatSimpleEvent } from "@fluxcore/systems/logging/formatter";
import { createLogEntry } from "@fluxcore/systems/logging/persistence";
import { sendLogEmbed } from "@fluxcore/systems/logging/sender";

const TITLES = { added: "Emoji Added", removed: "Emoji Removed", renamed: "Emoji Renamed" };

export async function logEmojiChange(
  emoji: GuildEmoji,
  change: keyof typeof TITLES,
  oldName?: string | null,
): Promise<void> {
  const config = await getLogConfig(emoji.guild.id, "server");
  if (!config?.enabled) return;

  await sendLogEmbed(
    emoji.guild,
    config.channelId,
    formatSimpleEvent("server", TITLES[change], { Name: emoji.name, Before: oldName }),
  );
  await createLogEntry({
    guildId: emoji.guild.id,
    category: "server",
    eventType: "emojiUpdate",
    targetId: emoji.id,
    content: { change, name: emoji.name, ...(oldName && { oldName }) },
  });
}
