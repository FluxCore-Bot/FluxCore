import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { Command } from "@fluxcore/types";
import { errorEmbed, logger } from "@fluxcore/utils";
import { getTicketByChannel } from "@fluxcore/systems/tickets/persistence";
import { closeTicketInDiscord } from "@fluxcore/systems/tickets/close";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("ticket-close")
    .setDescription("Close the current ticket")
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Reason for closing the ticket")
        .setRequired(false),
    ),
  category: "Tickets",
  cooldown: 5,
  async execute(interaction: ChatInputCommandInteraction) {
    const guildId = interaction.guildId;
    if (!guildId) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "This command can only be used in a server.")],
        ephemeral: true,
      });
      return;
    }

    const ticket = await getTicketByChannel(interaction.channelId);
    if (!ticket) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "This channel is not a ticket.")],
        ephemeral: true,
      });
      return;
    }

    if (ticket.status === "closed") {
      await interaction.reply({
        embeds: [errorEmbed("Error", "This ticket is already closed.")],
        ephemeral: true,
      });
      return;
    }

    await interaction.deferReply();

    try {
      const reason = interaction.options.getString("reason") ?? undefined;
      await closeTicketInDiscord(interaction.guild!, ticket, {
        closedBy: `<@${interaction.user.id}>`,
        reason,
        announce: (embed) => interaction.editReply({ embeds: [embed] }),
      });
    } catch (error) {
      logger.error(
        `Failed to close ticket in channel ${interaction.channelId}`,
        error instanceof Error ? error : new Error(String(error)),
      );
      await interaction.editReply({
        embeds: [errorEmbed("Error", "Failed to close the ticket. Please try again.")],
      });
    }
  },
};

export default command;
