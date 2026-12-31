import type { Guild } from "discord.js";
import { failureReason, requireTextChannel } from "../bridge/discord.js";
import { buildPanelComponents, buildPanelEmbed } from "./builder.js";
import { updatePanelMessageId } from "./persistence.js";
import type { TicketPanel } from "./types.js";

/** Post a ticket panel, or update it in place when it is already posted. */
export async function publishTicketPanel(guild: Guild, panel: TicketPanel): Promise<void> {
  const channel = requireTextChannel(guild, panel.channelId);
  const payload = { embeds: [buildPanelEmbed(panel)], components: buildPanelComponents(panel) };
  if (panel.messageId) {
    try {
      const existing = await channel.messages.fetch(panel.messageId);
      await existing.edit(payload);
      return;
    } catch (error) {
      if (failureReason(error) !== "messageMissing") throw error;
    }
  }
  const message = await channel.send(payload);
  await updatePanelMessageId(panel.id, message.id);
}
