import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
  type GuildMember,
} from "discord.js";
import type { Command } from "@fluxcore/types";
import {
  successEmbed,
  errorEmbed,
  checkPermissions,
  checkBotPermissions,
  isAboveTarget,
  logger,
} from "@fluxcore/utils";
import { MAX_REASON_LENGTH } from "@fluxcore/systems/moderation/constants";
import { postToModLog } from "@fluxcore/systems/moderation/modLog";
import { createModCase } from "@fluxcore/systems/moderation/persistence";
import { getModSettings } from "@fluxcore/systems/moderation/persistence";
import { dmOnPunishment } from "@fluxcore/systems/moderation/dm";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kick a member from the server")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("The member to kick")
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Reason for the kick")
        .setMaxLength(MAX_REASON_LENGTH),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
  category: "Moderation",
  cooldown: 5,
  async execute(interaction: ChatInputCommandInteraction) {
    if (
      !(await checkPermissions(interaction, [
        PermissionFlagsBits.KickMembers,
      ])) ||
      !(await checkBotPermissions(interaction, [
        PermissionFlagsBits.KickMembers,
      ]))
    ) {
      return;
    }

    const target = interaction.options.getMember("user") as GuildMember | null;
    const reason =
      interaction.options.getString("reason") ?? "No reason provided";

    if (!target) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "Could not find that member.")],
        ephemeral: true,
      });
      return;
    }

    if (target.id === interaction.user.id) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "You cannot kick yourself.")],
        ephemeral: true,
      });
      return;
    }

    if (target.id === interaction.client.user.id) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "I cannot kick myself.")],
        ephemeral: true,
      });
      return;
    }

    if (!target.kickable) {
      await interaction.reply({
        embeds: [errorEmbed("Error", "I cannot kick this member.")],
        ephemeral: true,
      });
      return;
    }

    const actor = interaction.member as GuildMember;
    if (!isAboveTarget(actor, target)) {
      await interaction.reply({
        embeds: [
          errorEmbed(
            "Error",
            "You cannot kick a member with an equal or higher role.",
          ),
        ],
        ephemeral: true,
      });
      return;
    }

    await interaction.deferReply();

    const modSettings = await getModSettings(interaction.guildId!);
    if (modSettings.dmOnPunishment) {
      await dmOnPunishment(target, interaction.guild!.name, "kicked", reason);
    }

    try {
      await target.kick(reason);
    } catch (error) {
      logger.error(
        `Failed to kick ${target.user.id} in guild ${interaction.guildId}`,
        error instanceof Error ? error : new Error(String(error)),
      );
      await interaction.editReply({
        embeds: [
          errorEmbed(
            "Kick Failed",
            "Failed to kick the member. They may have left the server.",
          ),
        ],
      });
      return;
    }

    const modCase = await createModCase({
      guildId: interaction.guildId!,
      targetId: target.id,
      moderatorId: interaction.user.id,
      action: "kick",
      reason,
    });
    await postToModLog(interaction.guild!, {
      action: "kick",
      targetId: target.id,
      moderatorId: interaction.user.id,
      reason,
      reference: `Case #${modCase.number}`,
    });

    await interaction.editReply({
      embeds: [
        successEmbed(
          "Member Kicked",
          `**${target.user.displayName}** was kicked.\n**Reason:** ${reason}`,
        ),
      ],
    });
  },
};

export default command;
