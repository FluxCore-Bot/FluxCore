import type { FastifyReply, FastifyRequest } from "fastify";
import { askBot } from "@fluxcore/systems/bridge/client";
import type { BotTask, BotTaskFailure } from "@fluxcore/systems/bridge/types";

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

export function botFailureMessage(request: FastifyRequest, reason: BotTaskFailure) {
  const errorKey = `errors:bot.${reason}`;
  return { error: request.t(errorKey), errorKey };
}

export interface BotTaskDone {
  channelId?: string;
  /** Translated: the change was saved, but Discord could not show it. */
  warning?: string;
}

/**
 * Have the bot do something in Discord and wait for the outcome. On failure the
 * reply is already sent and this returns null, so a route can never report a
 * success that did not happen.
 */
export async function performBotTask(
  request: FastifyRequest,
  reply: FastifyReply,
  task: BotTask,
): Promise<BotTaskDone | null> {
  const result = await askBot(task);
  if (!result.ok) {
    reply.code(STATUS[result.reason]).send(botFailureMessage(request, result.reason));
    return null;
  }
  return {
    channelId: result.channelId,
    ...(result.warning && { warning: botFailureMessage(request, result.warning).error }),
  };
}
