import type { Client, Guild } from "discord.js";
import { logger } from "@fluxcore/utils";
import { failureReason, requireTextChannel } from "../bridge/discord.js";
import { BotTaskError, type BotTaskFailure } from "../bridge/types.js";
import { buildEndedGiveawayEmbed } from "./embed.js";
import { claimGiveawayEnd, endGiveaway } from "./persistence.js";
import type { Giveaway } from "./types.js";
import { rerollWinners, selectWinners } from "./winner.js";

export interface GiveawayOutcome {
  giveaway: Giveaway;
  winners: string[];
  /** Set when the winners were saved but could not be announced. */
  warning?: BotTaskFailure;
}

const mention = (ids: string[]) => ids.map((id) => `<@${id}>`).join(", ");

async function announce(
  guild: Guild | undefined,
  giveaway: Giveaway,
  content: string,
): Promise<BotTaskFailure | undefined> {
  try {
    if (!guild) throw new BotTaskError("channelMissing");
    const channel = requireTextChannel(guild, giveaway.channelId);
    if (giveaway.messageId) {
      try {
        const message = await channel.messages.fetch(giveaway.messageId);
        await message.edit({ embeds: [buildEndedGiveawayEmbed(giveaway)], components: [] });
      } catch {
        // The message may be gone; the winners still deserve an announcement.
      }
    }
    // The prize is typed by staff, so it must not be able to ping anyone else.
    await channel.send({ content, allowedMentions: { parse: [], users: giveaway.winnerIds } });
    return undefined;
  } catch (error) {
    logger.error(
      `Failed to announce giveaway ${giveaway.id} results`,
      error instanceof Error ? error : new Error(String(error)),
    );
    return failureReason(error);
  }
}

async function dmWinners(client: Client, guild: Guild | undefined, giveaway: Giveaway): Promise<void> {
  for (const winnerId of giveaway.winnerIds) {
    try {
      const user = await client.users.fetch(winnerId);
      await user.send({
        content: `\u{1F389} You won **${giveaway.prize}** in **${guild?.name ?? "a server"}**! Contact <@${giveaway.hostId}> to claim your prize.`,
      });
    } catch {
      // DMs may be disabled
    }
  }
}

/** Draw winners and tell everyone. Null when it had already ended. */
export async function finishGiveaway(client: Client, due: Giveaway): Promise<GiveawayOutcome | null> {
  const winners = selectWinners(due);
  // The timer, a command and the dashboard can all get here at once.
  const giveaway = await claimGiveawayEnd(due.id, winners);
  if (!giveaway) return null;

  const guild = client.guilds.cache.get(giveaway.guildId);
  const warning = await announce(
    guild,
    giveaway,
    winners.length > 0
      ? `\u{1F389} Congratulations ${mention(winners)}! You won **${giveaway.prize}**!`
      : `\u{1F389} Giveaway for **${giveaway.prize}** ended with no valid entries.`,
  );
  await dmWinners(client, guild, giveaway);
  return { giveaway, winners, warning };
}

/** Draw new winners for an ended giveaway. Null when nobody is left to draw. */
export async function rerollGiveaway(client: Client, ended: Giveaway): Promise<GiveawayOutcome | null> {
  const winners = rerollWinners(ended);
  if (winners.length === 0) return null;

  const giveaway = await endGiveaway(ended.id, winners);
  const guild = client.guilds.cache.get(giveaway.guildId);
  const warning = await announce(
    guild,
    giveaway,
    `\u{1F389} Giveaway rerolled! New winner${winners.length > 1 ? "s" : ""}: ${mention(winners)} for **${giveaway.prize}**!`,
  );
  await dmWinners(client, guild, giveaway);
  return { giveaway, winners, warning };
}
