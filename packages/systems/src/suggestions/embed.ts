import { EmbedBuilder } from "discord.js";
import { STATUS_COLORS, STATUS_LABELS } from "./constants.js";
import type { Suggestion } from "./types.js";

export interface SuggestionAuthor {
  name: string;
  iconURL?: string;
}

/** The message shown in the suggestions channel, in any status. */
export function buildSuggestionEmbed(
  suggestion: Suggestion,
  /** Null when the server hides who suggested it. */
  author: SuggestionAuthor | null,
  decidedBy?: string,
): EmbedBuilder {
  const status = STATUS_LABELS[suggestion.status] ?? suggestion.status;
  const embed = new EmbedBuilder()
    .setTitle(`Suggestion #${suggestion.id}`)
    .setDescription(suggestion.content)
    .setColor(STATUS_COLORS[suggestion.status] ?? STATUS_COLORS.pending)
    .setFooter({ text: `Status: ${status} | By ${author?.name ?? "Anonymous"}` })
    .setTimestamp(suggestion.createdAt);
  if (author) embed.setAuthor(author);
  if (suggestion.statusReason) {
    embed.addFields({
      name: decidedBy ? `${status} by ${decidedBy}` : status,
      value: suggestion.statusReason.slice(0, 1024),
    });
  }
  return embed;
}
