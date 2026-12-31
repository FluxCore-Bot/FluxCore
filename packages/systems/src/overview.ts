import { getPrisma } from "@fluxcore/database";
import { isLockdownInForce } from "./antiraid/persistence.js";

const DAY_MS = 86_400_000;

/** Which counts the person asking may see. */
export interface OverviewAccess {
  tickets: boolean;
  suggestions: boolean;
  cases: boolean;
  warnings: boolean;
  security: boolean;
  rules: boolean;
}

/** Null for anything the asker may not see. */
export interface OverviewCounts {
  openTickets: number | null;
  pendingSuggestions: number | null;
  recentCases: number | null;
  recentWarnings: number | null;
  securityEvents: number | null;
  failedRules: number | null;
  lockdownActive: boolean | null;
}

/** What staff may need to act on, with "recent" meaning the last 24 hours. */
export async function getOverviewCounts(
  guildId: string,
  access: OverviewAccess,
  now: number = Date.now(),
): Promise<OverviewCounts> {
  const prisma = getPrisma();
  const since = { gte: new Date(now - DAY_MS) };
  const [openTickets, pendingSuggestions, recentCases, recentWarnings, securityEvents, failedRules, lockdownActive] =
    await Promise.all([
      // Claimed tickets have someone on them, and the Tickets page counts them apart.
      access.tickets ? prisma.ticket.count({ where: { guildId, status: "open" } }) : null,
      access.suggestions ? prisma.suggestion.count({ where: { guildId, status: "pending" } }) : null,
      access.cases ? prisma.modCase.count({ where: { guildId, createdAt: since } }) : null,
      access.warnings ? prisma.warning.count({ where: { guildId, createdAt: since } }) : null,
      access.security ? prisma.raidEvent.count({ where: { guildId, triggeredAt: since } }) : null,
      access.rules ? prisma.actionLog.count({ where: { guildId, success: false, executedAt: since } }) : null,
      access.security ? isLockdownInForce(guildId) : null,
    ]);
  return {
    openTickets,
    pendingSuggestions,
    recentCases,
    recentWarnings,
    securityEvents,
    failedRules,
    lockdownActive,
  };
}
