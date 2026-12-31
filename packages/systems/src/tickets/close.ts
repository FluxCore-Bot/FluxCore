import { AttachmentBuilder, type Guild, type GuildTextBasedChannel } from "discord.js";
import { infoEmbed, logger } from "@fluxcore/utils";
import { getTicketSettings } from "./config.js";
import { TRANSCRIPT_FETCH_LIMIT } from "./constants.js";
import { closeTicket } from "./persistence.js";
import { buildTranscriptHtml } from "./transcript.js";
import type { Ticket } from "./types.js";

const DELETE_DELAY_MS = 5000;

const asError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

async function postTranscript(
  guild: Guild,
  channel: GuildTextBasedChannel,
  ticket: Ticket,
  closedBy: string,
  reason?: string,
): Promise<string | undefined> {
  const { transcriptChannelId } = await getTicketSettings(ticket.guildId);
  const target = transcriptChannelId ? guild.channels.cache.get(transcriptChannelId) : undefined;
  if (!target?.isTextBased()) return undefined;

  const messages = await channel.messages.fetch({ limit: TRANSCRIPT_FETCH_LIMIT });
  const html = buildTranscriptHtml(
    ticket,
    messages.reverse().map((m) => ({
      author: m.author.displayName ?? m.author.username,
      authorId: m.author.id,
      avatarUrl: m.author.displayAvatarURL({ size: 64 }),
      content: m.content,
      timestamp: m.createdAt,
      attachments: m.attachments.map((a) => a.url),
    })),
    guild.name,
  );
  const sent = await target.send({
    embeds: [
      infoEmbed(
        "Ticket Transcript",
        `Ticket #${ticket.id} by <@${ticket.userId}>\nClosed by ${closedBy}${reason ? `\nReason: ${reason}` : ""}`,
      ),
    ],
    files: [new AttachmentBuilder(Buffer.from(html), { name: `transcript-${ticket.id}.html` })],
  });
  return sent.url;
}

/**
 * Close a ticket everywhere: save the transcript, record it as closed, say so
 * in the channel and delete the channel shortly after. Used by the button, the
 * slash command, the dashboard and auto-close, so they cannot drift apart.
 */
export async function closeTicketInDiscord(
  guild: Guild,
  ticket: Ticket,
  options: {
    /** A mention, or a plain name for automatic closing. */
    closedBy: string;
    reason?: string;
    /** Where to say it is closed. Defaults to a message in the ticket. */
    announce?: (embed: ReturnType<typeof infoEmbed>) => Promise<unknown>;
  },
): Promise<void> {
  const { closedBy, reason } = options;
  const found = guild.channels.cache.get(ticket.channelId);
  const channel = found?.isTextBased() ? found : undefined;

  let transcriptUrl: string | undefined;
  if (channel) {
    try {
      transcriptUrl = await postTranscript(guild, channel, ticket, closedBy, reason);
    } catch (error) {
      logger.error(`Failed to generate transcript for ticket ${ticket.id}`, asError(error));
    }
  }

  await closeTicket(ticket.id, reason, transcriptUrl);

  const embed = infoEmbed(
    "Ticket Closed",
    `This ticket has been closed by ${closedBy}.${reason ? `\n**Reason:** ${reason}` : ""}${transcriptUrl ? `\n[View Transcript](${transcriptUrl})` : ""}`,
  );
  try {
    await (options.announce ? options.announce(embed) : channel?.send({ embeds: [embed] }));
  } catch (error) {
    logger.warn(`Could not announce that ticket ${ticket.id} is closed: ${asError(error).message}`);
  }

  if (!channel) return;
  setTimeout(() => {
    channel.delete().catch((error: unknown) =>
      logger.error(`Failed to delete ticket channel ${ticket.channelId}`, asError(error)),
    );
  }, DELETE_DELAY_MS);
}
