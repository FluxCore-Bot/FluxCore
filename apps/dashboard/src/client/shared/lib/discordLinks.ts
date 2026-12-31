/** Opens a channel, or one message in it, in Discord. */
export function discordLink(guildId: string, channelId: string, messageId?: string): string {
  return ["https://discord.com/channels", guildId, channelId, messageId].filter(Boolean).join("/");
}
