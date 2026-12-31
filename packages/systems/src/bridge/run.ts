import type { Client } from "discord.js";
import { logger } from "@fluxcore/utils";
import { liftLockdown } from "../antiraid/actions.js";
import { recordRaidEvent } from "../antiraid/alert.js";
import { isLockdownInForce } from "../antiraid/persistence.js";
import { finishGiveaway, rerollGiveaway } from "../giveaways/finish.js";
import { getGiveaway } from "../giveaways/persistence.js";
import { getRolePanel } from "../rolePanel/persistence.js";
import { publishRolePanel, refreshRolePanel } from "../rolePanel/publish.js";
import { getScheduledMessageById } from "../scheduled-messages/persistence.js";
import { sendScheduledMessage } from "../scheduled-messages/send.js";
import { VALID_STATUSES } from "../suggestions/constants.js";
import { decideSuggestion } from "../suggestions/decide.js";
import { closeTicketInDiscord } from "../tickets/close.js";
import { getTicketById, getTicketPanel } from "../tickets/persistence.js";
import { publishTicketPanel } from "../tickets/publish.js";
import { getWelcomeConfig } from "../welcome/config.js";
import { deliverWelcomeMessage } from "../welcome/send.js";
import { failureReason, requireTextChannel } from "./discord.js";
import { BotTaskError, type BotTask, type BotTaskFailure, type BotTaskResult } from "./types.js";

type Done = { warning?: BotTaskFailure; channelId?: string };

/** The record, provided it exists and belongs to the server that was asked about. */
function owned<T extends { guildId: string }>(record: T | null, guildId: string): T {
  if (!record || record.guildId !== guildId) throw new BotTaskError("notFound");
  return record;
}

async function perform(client: Client, task: BotTask): Promise<Done> {
  const guild = client.guilds.cache.get(task.guildId);
  if (!guild) throw new BotTaskError("notFound");

  switch (task.type) {
    case "rolePanel.publish": {
      const panel = owned(await getRolePanel(task.id), task.guildId);
      await publishRolePanel(guild, panel);
      return { channelId: panel.channelId };
    }
    case "rolePanel.refresh":
      await refreshRolePanel(guild, owned(await getRolePanel(task.id), task.guildId));
      return {};
    case "ticketPanel.publish": {
      const panel = owned(await getTicketPanel(task.id), task.guildId);
      await publishTicketPanel(guild, panel);
      return { channelId: panel.channelId };
    }
    case "ticket.close": {
      const ticket = owned(await getTicketById(task.id), task.guildId);
      if (ticket.status === "closed") throw new BotTaskError("notAllowedNow");
      await closeTicketInDiscord(guild, ticket, { closedBy: `<@${task.userId}>`, reason: task.reason });
      return {};
    }
    case "scheduled.test": {
      const message = await getScheduledMessageById(task.id, task.guildId);
      if (!message) throw new BotTaskError("notFound");
      // A test must not ping the whole server.
      await sendScheduledMessage(guild, message, { allowedMentions: { parse: [] } });
      return { channelId: message.channelId };
    }
    case "welcome.test": {
      const config = await getWelcomeConfig(task.guildId);
      if (!config?.welcomeEnabled) throw new BotTaskError("notAllowedNow");
      const channel = requireTextChannel(guild, config.welcomeChannelId);
      const { sent, error } = await deliverWelcomeMessage({
        channel,
        member: await guild.members.fetch(task.userId),
        style: config.welcomeMessageStyle,
        content: config.welcomeContent,
        embedConfig: config.welcomeMessage,
        imageEnabled: config.welcomeImageEnabled,
        imageSettings: config.welcomeImageConfig,
        attachmentName: "welcome.png",
        label: "welcome",
      });
      if (error) throw error;
      if (sent === 0) throw new BotTaskError("nothingToSend");
      return { channelId: channel.id };
    }
    case "giveaway.end": {
      const giveaway = owned(await getGiveaway(task.id, task.guildId), task.guildId);
      const outcome = giveaway.ended ? null : await finishGiveaway(client, giveaway);
      if (!outcome) throw new BotTaskError("notAllowedNow");
      return { warning: outcome.warning };
    }
    case "giveaway.reroll": {
      const giveaway = owned(await getGiveaway(task.id, task.guildId), task.guildId);
      const outcome = giveaway.ended ? await rerollGiveaway(client, giveaway) : null;
      if (!outcome) throw new BotTaskError("notAllowedNow");
      return { warning: outcome.warning };
    }
    case "lockdown.lift": {
      if (!(await isLockdownInForce(task.guildId))) throw new BotTaskError("notAllowedNow");
      const count = await liftLockdown(guild);
      // Nothing opened up: the bot may not change the channels' permissions.
      if (count === 0) throw new BotTaskError("cannotPost");
      await recordRaidEvent(guild, "lockdown", { executorId: task.userId, action: "lift", count });
      return {};
    }
    case "suggestion.setStatus": {
      const status = VALID_STATUSES.find((s) => s === task.status);
      if (!status) throw new BotTaskError("notAllowedNow");
      const decision = await decideSuggestion(client, { ...task, status });
      if (!decision) throw new BotTaskError("notFound");
      return { warning: decision.warning };
    }
    default:
      throw new BotTaskError("failed");
  }
}

/** Do what the dashboard asked for and say how it went. Never throws. */
export async function runBotTask(client: Client, task: BotTask): Promise<BotTaskResult> {
  try {
    return { ok: true, ...(await perform(client, task)) };
  } catch (error) {
    const reason = failureReason(error);
    logger.warn(
      `Task ${task.type} for guild ${task.guildId} failed (${reason}): ${error instanceof Error ? error.message : String(error)}`,
    );
    return { ok: false, reason };
  }
}
