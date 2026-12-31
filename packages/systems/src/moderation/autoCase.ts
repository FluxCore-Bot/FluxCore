import { logger } from "@fluxcore/utils";
import type { LogGuild } from "../logging/sender.js";
import { postToModLog } from "./modLog.js";
import { createModCase } from "./persistence.js";

/** The parts of a discord.js GuildMember needed to record what happened to them. */
export interface PunishedMember {
  id: string;
  guild: LogGuild;
  client: { user: { id: string } };
}

/**
 * Record a punishment the bot gave on its own as a case, with the bot as its
 * moderator, so it shows in the member's history. The punishment stands even
 * if this fails.
 */
export async function recordAutomaticCase(
  member: PunishedMember,
  punishment: { action: "timeout" | "kick" | "ban"; reason: string; /** Seconds. */ duration?: number },
): Promise<void> {
  const { action, reason, duration } = punishment;
  try {
    const moderatorId = member.client.user.id;
    const modCase = await createModCase({
      guildId: member.guild.id,
      targetId: member.id,
      moderatorId,
      action,
      reason,
      duration,
      expiresAt: duration === undefined ? undefined : new Date(Date.now() + duration * 1000),
    });
    await postToModLog(member.guild, {
      action,
      targetId: member.id,
      moderatorId,
      reason,
      expiresAt: modCase.expiresAt,
      reference: `Case #${modCase.number}`,
    });
  } catch (error) {
    logger.error(
      `Failed to record an automatic ${action} of ${member.id}`,
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}
