import type { FastifyReply } from "fastify";
import { askBot } from "@fluxcore/systems/bridge/client";
import type { BotTask, BotTaskFailure } from "@fluxcore/systems/bridge/types";
import { problem } from "./problem.js";

const STATUS: Record<BotTaskFailure, number> = {
  unreachable: 503,
  notFound: 404,
  channelMissing: 409,
  cannotPost: 409,
  messageMissing: 409,
  nothingToSend: 400,
  notAllowedNow: 409,
  failed: 502,
};

export const botFailure = (reason: BotTaskFailure) => problem(`errors:bot.${reason}`, `Bot task failed: ${reason}`);

export interface BotTaskDone {
  channelId?: string;
  /** The key of a text for people: the change was saved, but Discord could not show it. */
  warning?: string;
}

/**
 * Have the bot do something in Discord and wait for the outcome. On failure the
 * reply is already sent and this returns null, so a route can never report a
 * success that did not happen.
 */
export async function performBotTask(
  reply: FastifyReply,
  task: BotTask,
): Promise<BotTaskDone | null> {
  const result = await askBot(task);
  if (!result.ok) {
    reply.code(STATUS[result.reason]).send(botFailure(result.reason));
    return null;
  }
  return {
    channelId: result.channelId,
    ...(result.warning && { warning: botFailure(result.warning).errorKey }),
  };
}
