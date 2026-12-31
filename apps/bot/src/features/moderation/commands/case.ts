import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { Command } from "@fluxcore/types";
import {
  errorEmbed,
  checkPermissions,
} from "@fluxcore/utils";
import { getModCaseByNumber } from "@fluxcore/systems/moderation/persistence";
import type { ModCase } from "@fluxcore/systems/moderation/types";

const unixSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

/** What went wrong lifting a tempban, or null if there is nothing to report. */
function describeUnbanProblem(modCase: ModCase): string | null {
  const lastError = `Last error: ${modCase.unbanError ?? "unknown"}`.slice(0, 800);
  if (modCase.unbanFailedAt) {
    return `The bot gave up <t:${unixSeconds(modCase.unbanFailedAt)}:R>. The member needs unbanning by hand.\n${lastError}`;
  }
  if (modCase.active && modCase.unbanRetryAt) {
    return `Failed attempts: ${modCase.unbanAttempts}. Next try <t:${unixSeconds(modCase.unbanRetryAt)}:R>.\n${lastError}`;
  }
  return null;
}

export function buildCaseEmbed(modCase: ModCase): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(`Case #${modCase.number}`)
    .setColor(0xa3a6ff)
    .addFields(
      { name: "Action", value: modCase.action, inline: true },
      { name: "Target", value: `<@${modCase.targetId}>`, inline: true },
      { name: "Moderator", value: `<@${modCase.moderatorId}>`, inline: true },
      { name: "Reason", value: modCase.reason ?? "No reason provided" },
      { name: "Active", value: modCase.active ? "Yes" : "No", inline: true },
      { name: "Created", value: `<t:${unixSeconds(modCase.createdAt)}:f>`, inline: true },
    );

  if (modCase.duration) {
    embed.addFields({ name: "Duration", value: `${modCase.duration}s`, inline: true });
  }
  if (modCase.expiresAt) {
    embed.addFields({ name: "Expires", value: `<t:${unixSeconds(modCase.expiresAt)}:R>`, inline: true });
  }
  const unbanProblem = describeUnbanProblem(modCase);
  if (unbanProblem) embed.addFields({ name: "Unban", value: unbanProblem });

  return embed;
}

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("case")
    .setDescription("View a moderation case by its number")
    .addIntegerOption((option) =>
      option
        .setName("id")
        .setDescription("The case number to look up")
        .setRequired(true)
        .setMinValue(1),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  category: "Moderation",
  cooldown: 3,
  async execute(interaction: ChatInputCommandInteraction) {
    if (
      !(await checkPermissions(interaction, [
        PermissionFlagsBits.ManageMessages,
      ]))
    ) {
      return;
    }

    const caseNumber = interaction.options.getInteger("id", true);
    const modCase = await getModCaseByNumber(caseNumber, interaction.guildId!);

    if (!modCase) {
      await interaction.reply({
        embeds: [errorEmbed("Not Found", `Case **#${caseNumber}** was not found.`)],
        ephemeral: true,
      });
      return;
    }

    await interaction.reply({ embeds: [buildCaseEmbed(modCase)] });
  },
};

export default command;
