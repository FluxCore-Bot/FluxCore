import type { GuildMember } from "discord.js";
import { getPrisma } from "@fluxcore/database";
import { logger } from "@fluxcore/utils";
import type { LogGuild } from "../logging/sender.js";
import { postToModLog } from "../moderation/modLog.js";
import { createModCase } from "../moderation/persistence.js";

const DEFAULT_TIMEOUT_SECONDS = 3600;

/** The parts of a discord.js GuildMember needed to punish them. */
export type PunishableMember = Pick<GuildMember, "timeout" | "kick" | "ban"> & {
  guild: LogGuild;
  client: { user: { id: string } };
};

export async function checkAndExecutePunishment(
  guildId: string,
  userId: string,
  warnCount: number,
  member: PunishableMember,
): Promise<{ triggered: boolean; action?: string; threshold?: number }> {
  const prisma = getPrisma();
  // Find matching punishment threshold
  const punishment = await prisma.warnPunishment.findFirst({
    where: { guildId, threshold: { lte: warnCount } },
    orderBy: { threshold: "desc" },
  });

  if (!punishment) return { triggered: false };

  // Only execute if warnCount exactly matches threshold (to avoid re-triggering)
  if (punishment.threshold !== warnCount) return { triggered: false };

  const { action, threshold } = punishment;
  const reason = `Warn escalation: ${warnCount} warnings`;
  const duration = action === "timeout" ? (punishment.duration ?? DEFAULT_TIMEOUT_SECONDS) : undefined;

  try {
    switch (action) {
      case "timeout":
        await member.timeout((duration ?? DEFAULT_TIMEOUT_SECONDS) * 1000, reason);
        break;
      case "kick":
        await member.kick(reason);
        break;
      case "ban":
        await member.ban({ reason });
        break;
    }
  } catch (error) {
    logger.error(
      `Failed to execute warn escalation for ${userId}`,
      error instanceof Error ? error : new Error(String(error)),
    );
    return { triggered: false };
  }

  if (action === "timeout" || action === "kick" || action === "ban") {
    await recordEscalation(guildId, userId, member, { action, reason, duration });
  }
  return { triggered: true, action, threshold };
}

/**
 * Record an automatic punishment as a case, with the bot as its moderator, so
 * it shows in the member's history. The punishment stands even if this fails.
 */
async function recordEscalation(
  guildId: string,
  userId: string,
  member: PunishableMember,
  { action, reason, duration }: { action: "timeout" | "kick" | "ban"; reason: string; duration?: number },
): Promise<void> {
  try {
    const moderatorId = member.client.user.id;
    const modCase = await createModCase({
      guildId,
      targetId: userId,
      moderatorId,
      action,
      reason,
      duration,
      expiresAt: duration === undefined ? undefined : new Date(Date.now() + duration * 1000),
    });
    await postToModLog(member.guild, {
      action,
      targetId: userId,
      moderatorId,
      reason,
      expiresAt: modCase.expiresAt,
      reference: `Case #${modCase.number}`,
    });
  } catch (error) {
    logger.error(
      `Failed to record warn escalation for ${userId}`,
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}
