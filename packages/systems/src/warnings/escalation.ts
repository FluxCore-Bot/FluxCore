import type { GuildMember } from "discord.js";
import { getPrisma } from "@fluxcore/database";
import { logger } from "@fluxcore/utils";
import { recordAutomaticCase, type PunishedMember } from "../moderation/autoCase.js";

const DEFAULT_TIMEOUT_SECONDS = 3600;

/** The parts of a discord.js GuildMember needed to punish them. */
export type PunishableMember = Pick<GuildMember, "timeout" | "kick" | "ban"> & PunishedMember;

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
    await recordAutomaticCase(member, { action, reason, duration });
  }
  return { triggered: true, action, threshold };
}
