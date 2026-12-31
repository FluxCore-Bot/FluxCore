import { EmbedBuilder, type Guild, type MessageMentionOptions } from "discord.js";
import { requireTextChannel } from "../bridge/discord.js";
import { BotTaskError } from "../bridge/types.js";
import type { ScheduledMessageEmbed, ScheduledMessageRow } from "./types.js";

export type ScheduledGuildInfo = Pick<Guild, "id" | "name" | "memberCount" | "iconURL">;

/** The variables that make sense without a member: there is nobody to greet. */
export function replaceScheduledVariables(text: string, guild: ScheduledGuildInfo): string {
  const values: Record<string, string> = {
    "{server}": guild.name,
    "{server.id}": guild.id,
    "{server.icon}": guild.iconURL({ size: 256 }) ?? "",
    "{membercount}": guild.memberCount.toLocaleString("en-US"),
  };
  // One pass, so a server name containing "{membercount}" stays as it is.
  return text.replace(/\{(?:server(?:\.id|\.icon)?|membercount)\}/g, (token) => values[token] ?? token);
}

export function buildScheduledEmbed(embed: ScheduledMessageEmbed, guild: ScheduledGuildInfo): EmbedBuilder {
  const fill = (text: string) => replaceScheduledVariables(text, guild);
  const builder = new EmbedBuilder();
  if (embed.title) builder.setTitle(fill(embed.title));
  if (embed.description) builder.setDescription(fill(embed.description));
  if (embed.color !== undefined) builder.setColor(embed.color);
  // Both can be just "{server.icon}", which is empty for a server without one.
  if (embed.thumbnail) builder.setThumbnail(fill(embed.thumbnail) || null);
  if (embed.image) builder.setImage(fill(embed.image) || null);
  if (embed.footer) builder.setFooter({ text: fill(embed.footer) });
  for (const field of embed.fields ?? []) {
    builder.addFields({ name: fill(field.name), value: fill(field.value), inline: field.inline });
  }
  return builder;
}

/** Post a scheduled message to its channel. */
export async function sendScheduledMessage(
  guild: Guild,
  row: Pick<ScheduledMessageRow, "channelId" | "message">,
  options: { allowedMentions?: MessageMentionOptions } = {},
): Promise<void> {
  const channel = requireTextChannel(guild, row.channelId);
  const { type, embed, content } = row.message;
  if (type === "embed" && embed) {
    await channel.send({ embeds: [buildScheduledEmbed(embed, guild)], ...options });
  } else if (content) {
    await channel.send({ content: replaceScheduledVariables(content, guild), ...options });
  } else {
    throw new BotTaskError("nothingToSend");
  }
}
