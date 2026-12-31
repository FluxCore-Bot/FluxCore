import { DiscordAPIError, type Guild, type GuildTextBasedChannel } from "discord.js";
import { BotTaskError, type BotTaskFailure } from "./types.js";

const REASON_BY_CODE: Record<number, BotTaskFailure> = {
  10003: "channelMissing",
  10008: "messageMissing",
  50001: "cannotPost",
  50013: "cannotPost",
};

/** Say why Discord refused, in terms the dashboard can explain. */
export function failureReason(error: unknown): BotTaskFailure {
  if (error instanceof BotTaskError) return error.reason;
  if (error instanceof DiscordAPIError) return REASON_BY_CODE[Number(error.code)] ?? "failed";
  return "failed";
}

export function requireTextChannel(guild: Guild, channelId: string | null): GuildTextBasedChannel {
  const channel = channelId ? guild.channels.cache.get(channelId) : undefined;
  if (!channel?.isTextBased()) throw new BotTaskError("channelMissing");
  return channel;
}
