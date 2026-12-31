import type { Event } from "@fluxcore/types";
import type { Message, PartialMessage } from "discord.js";
import { getLogConfig, isIgnored } from "@fluxcore/systems/logging/config";
import { createLogEntry } from "@fluxcore/systems/logging/persistence";
import { sendLogEmbed } from "@fluxcore/systems/logging/sender";
import { formatMessageUpdate, formatSimpleEvent } from "@fluxcore/systems/logging/formatter";

/** Pinning a message arrives as an update to it. */
async function logPinChange(
  before: Message | PartialMessage,
  after: Message | PartialMessage,
): Promise<void> {
  // A message the bot had not seen before has no "before" to compare with.
  if (!after.guild || before.partial || after.partial || before.pinned === after.pinned) return;
  const config = await getLogConfig(after.guild.id, "message");
  if (!config?.enabled || isIgnored(config, after.channelId)) return;

  await sendLogEmbed(
    after.guild,
    config.channelId,
    formatSimpleEvent("message", after.pinned ? "Message Pinned" : "Message Unpinned", {
      Channel: `<#${after.channelId}>`,
      Author: `<@${after.author.id}>`,
      Message: `[Open](${after.url})`,
    }),
  );
  await createLogEntry({
    guildId: after.guild.id,
    category: "message",
    eventType: after.pinned ? "messagePin" : "messageUnpin",
    targetId: after.author.id,
    content: { channelId: after.channelId, content: after.content.slice(0, 2000) },
  });
}

const event: Event<"messageUpdate"> = {
  name: "messageUpdate",
  async execute(oldMessage: Message | PartialMessage, newMessage: Message | PartialMessage) {
    if (!newMessage.guild) return;
    await logPinChange(oldMessage, newMessage);
    if (newMessage.author?.bot) return;
    // Skip if content did not change (e.g. embed-only updates)
    if (oldMessage.content === newMessage.content) return;

    const config = await getLogConfig(newMessage.guild.id, "message");
    if (!config?.enabled) return;
    if (isIgnored(config, newMessage.channelId, newMessage.member?.roles)) return;

    const embed = formatMessageUpdate(oldMessage, newMessage);
    await sendLogEmbed(newMessage.guild, config.channelId, embed);

    await createLogEntry({
      guildId: newMessage.guild.id,
      category: "message",
      eventType: "messageUpdate",
      targetId: newMessage.author?.id,
      content: {
        channelId: newMessage.channelId,
        before: oldMessage.content?.slice(0, 2000),
        after: newMessage.content?.slice(0, 2000),
      },
    });
  },
};

export default event;
