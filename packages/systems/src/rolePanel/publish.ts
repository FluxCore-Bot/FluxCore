import type { Guild, Message } from "discord.js";
import { logger } from "@fluxcore/utils";
import { failureReason, requireTextChannel } from "../bridge/discord.js";
import { BotTaskError } from "../bridge/types.js";
import { buildButtonComponents, buildDropdownComponent, buildPanelEmbed } from "./builder.js";
import { updatePanelMessageId, updateRolePanel } from "./persistence.js";
import type { RolePanel } from "./types.js";

function panelMessage(panel: RolePanel) {
  return {
    embeds: [buildPanelEmbed(panel)],
    components:
      panel.type === "button"
        ? buildButtonComponents(panel)
        : panel.type === "dropdown"
          ? [buildDropdownComponent(panel)]
          : [],
  };
}

async function addReactions(message: Message, panel: RolePanel): Promise<void> {
  if (panel.type !== "reaction") return;
  for (const { emoji } of panel.roles) {
    if (!emoji) continue;
    try {
      await message.react(emoji);
    } catch {
      logger.warn(`Failed to add reaction ${emoji} for panel ${panel.id}`);
    }
  }
}

/** Bring an already posted panel up to date. */
export async function refreshRolePanel(guild: Guild, panel: RolePanel): Promise<void> {
  if (!panel.messageId) throw new BotTaskError("messageMissing");
  if (panel.roles.length === 0) throw new BotTaskError("nothingToSend");
  const channel = requireTextChannel(guild, panel.channelId);
  const message = await channel.messages.fetch(panel.messageId);
  await message.edit(panelMessage(panel));
  await addReactions(message, panel);
}

/** Post a panel, or update it in place when it is already in that channel. */
export async function publishRolePanel(
  guild: Guild,
  panel: RolePanel,
  channelId: string = panel.channelId,
): Promise<void> {
  if (panel.roles.length === 0) throw new BotTaskError("nothingToSend");
  if (panel.messageId && channelId === panel.channelId) {
    try {
      await refreshRolePanel(guild, panel);
      return;
    } catch (error) {
      if (failureReason(error) !== "messageMissing") throw error;
    }
  }
  const message = await requireTextChannel(guild, channelId).send(panelMessage(panel));
  await updatePanelMessageId(panel.id, message.id);
  // Remember where it went, or later edits would look in the wrong channel.
  if (channelId !== panel.channelId) await updateRolePanel(panel.id, panel.guildId, { channelId });
  await addReactions(message, panel);
}
