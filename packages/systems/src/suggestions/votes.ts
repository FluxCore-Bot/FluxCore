import type { MessageReaction, PartialMessageReaction } from "discord.js";
import { getPrisma } from "@fluxcore/database";
import { DOWNVOTE_EMOJI, UPVOTE_EMOJI } from "./constants.js";
import { updateSuggestionVotes } from "./persistence.js";

/** Keep a suggestion's vote counts in step with its reactions. */
export async function handleSuggestionVote(
  reaction: MessageReaction | PartialMessageReaction,
): Promise<void> {
  const emoji = reaction.emoji.name;
  if (emoji !== UPVOTE_EMOJI && emoji !== DOWNVOTE_EMOJI) return;
  // Suggestions are posted by the bot, so nobody else's message can be one.
  if (!reaction.message.guildId) return;

  const suggestion = await getPrisma().suggestion.findFirst({
    where: { guildId: reaction.message.guildId, messageId: reaction.message.id },
    select: { id: true },
  });
  if (!suggestion) return;

  const message = await reaction.message.fetch();
  const count = (name: string) => {
    const found = message.reactions.cache.find((r) => r.emoji.name === name);
    // The bot adds one of each so people can click them.
    return found ? Math.max(0, found.count - (found.me ? 1 : 0)) : 0;
  };
  await updateSuggestionVotes(suggestion.id, count(UPVOTE_EMOJI), count(DOWNVOTE_EMOJI));
}
