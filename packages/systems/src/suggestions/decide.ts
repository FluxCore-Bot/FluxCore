import { EmbedBuilder, type Client } from "discord.js";
import { logger } from "@fluxcore/utils";
import { failureReason, requireTextChannel } from "../bridge/discord.js";
import type { BotTaskFailure } from "../bridge/types.js";
import { getSuggestionSettings } from "./config.js";
import { STATUS_COLORS, STATUS_LABELS } from "./constants.js";
import { buildSuggestionEmbed } from "./embed.js";
import { updateSuggestionStatus } from "./persistence.js";
import type { Suggestion, SuggestionStatus } from "./types.js";

export interface SuggestionDecision {
  suggestion: Suggestion;
  /** Set when the decision was saved but its message could not be updated. */
  warning?: BotTaskFailure;
}

/** Record a decision, update the suggestion's message and tell its author. */
export async function decideSuggestion(
  client: Client,
  input: { id: number; guildId: string; status: SuggestionStatus; userId: string; reason?: string },
): Promise<SuggestionDecision | null> {
  const suggestion = await updateSuggestionStatus(
    input.id,
    input.guildId,
    input.status,
    input.userId,
    input.reason,
  );
  if (!suggestion) return null;

  const guild = client.guilds.cache.get(input.guildId);
  const settings = await getSuggestionSettings(input.guildId);
  const author = await client.users.fetch(suggestion.userId).catch(() => null);
  let warning: BotTaskFailure | undefined;

  if (guild && suggestion.messageId) {
    try {
      const channel = requireTextChannel(guild, settings.channelId);
      const message = await channel.messages.fetch(suggestion.messageId);
      const decidedBy = await client.users.fetch(input.userId).catch(() => null);
      const shown =
        settings.anonymousMode || !author
          ? null
          : { name: author.displayName, iconURL: author.displayAvatarURL({ size: 64 }) };
      await message.edit({ embeds: [buildSuggestionEmbed(suggestion, shown, decidedBy?.displayName)] });
    } catch (error) {
      warning = failureReason(error);
      logger.error(
        `Failed to update suggestion message #${suggestion.id}`,
        error instanceof Error ? error : new Error(String(error)),
      );
    }
  }

  if (settings.dmOnStatusChange && author) {
    const status = STATUS_LABELS[suggestion.status] ?? suggestion.status;
    const embed = new EmbedBuilder()
      .setTitle("Suggestion Update")
      .setDescription(
        `Your suggestion (#${suggestion.id}) in **${guild?.name ?? "a server"}** has been **${status}**.` +
          (input.reason ? `\n\n**Reason:** ${input.reason}` : ""),
      )
      .setColor(STATUS_COLORS[suggestion.status] ?? STATUS_COLORS.pending)
      .setTimestamp();
    await author.send({ embeds: [embed] }).catch(() => {
      // DMs may be disabled
    });
  }

  return { suggestion, warning };
}
