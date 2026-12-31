import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { Command } from "@fluxcore/types";
import { errorEmbed, successEmbed, checkPermissions, logger } from "@fluxcore/utils";
import { decideSuggestion } from "@fluxcore/systems/suggestions/decide";
import { STATUS_LABELS } from "@fluxcore/systems/suggestions/constants";
import type { SuggestionStatus } from "@fluxcore/systems/suggestions/types";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("suggestion")
    .setDescription("Manage suggestions")
    .addSubcommand((sub) =>
      sub
        .setName("approve")
        .setDescription("Approve a suggestion")
        .addIntegerOption((opt) =>
          opt.setName("id").setDescription("Suggestion ID").setRequired(true).setMinValue(1),
        )
        .addStringOption((opt) =>
          opt.setName("reason").setDescription("Reason for approval").setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("deny")
        .setDescription("Deny a suggestion")
        .addIntegerOption((opt) =>
          opt.setName("id").setDescription("Suggestion ID").setRequired(true).setMinValue(1),
        )
        .addStringOption((opt) =>
          opt.setName("reason").setDescription("Reason for denial").setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("implement")
        .setDescription("Mark a suggestion as implemented")
        .addIntegerOption((opt) =>
          opt.setName("id").setDescription("Suggestion ID").setRequired(true).setMinValue(1),
        ),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  category: "Suggestions",
  cooldown: 3,
  async execute(interaction: ChatInputCommandInteraction) {
    if (!(await checkPermissions(interaction, [PermissionFlagsBits.ManageGuild]))) {
      return;
    }

    const guildId = interaction.guildId;
    if (!guildId) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "This command can only be used in a server.")],
        ephemeral: true,
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    const suggestionId = interaction.options.getInteger("id", true);
    const reason = interaction.options.getString("reason") ?? null;

    await interaction.deferReply({ ephemeral: true });

    try {
      let newStatus: SuggestionStatus;
      switch (subcommand) {
        case "approve":
          newStatus = "approved";
          break;
        case "deny":
          newStatus = "denied";
          break;
        case "implement":
          newStatus = "implemented";
          break;
        default:
          await interaction.editReply({
            embeds: [errorEmbed("Error", "Unknown subcommand.")],
          });
          return;
      }

      const decision = await decideSuggestion(interaction.client, {
        id: suggestionId,
        guildId,
        status: newStatus,
        userId: interaction.user.id,
        reason: reason ?? undefined,
      });

      if (!decision) {
        await interaction.editReply({
          embeds: [errorEmbed("Not Found", `Suggestion #${suggestionId} was not found.`)],
        });
        return;
      }

      await interaction.editReply({
        embeds: [
          successEmbed(
            "Suggestion Updated",
            `Suggestion #${suggestionId} has been **${STATUS_LABELS[newStatus]}**.` +
              (reason ? `\n**Reason:** ${reason}` : ""),
          ),
        ],
      });
    } catch (error) {
      logger.error(
        `Failed to update suggestion #${suggestionId} in guild ${guildId}`,
        error instanceof Error ? error : new Error(String(error)),
      );
      await interaction.editReply({
        embeds: [errorEmbed("Error", "Failed to update suggestion. Please try again later.")],
      });
    }
  },
};

export default command;
