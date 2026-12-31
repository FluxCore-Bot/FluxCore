import { getPrisma } from "@fluxcore/database";

/** How many of each kind a member's history shows. */
export const HISTORY_LIMIT = 50;

/** Which kinds of record the person asking may see. */
export interface HistoryAccess {
  cases: boolean;
  warnings: boolean;
  logs: boolean;
  security: boolean;
}

export interface HistoryEntry {
  /** Unique across kinds, e.g. "case-12". */
  key: string;
  kind: keyof HistoryAccess;
  /** The action, event type or raid event type. */
  type: string;
  /** What staff call it: a case or warning number. */
  number?: number;
  moderatorId?: string;
  reason?: string;
  at: Date;
}

export interface MemberHistory {
  entries: HistoryEntry[];
  /** Everything on record, by kind. Null for a kind the asker may not see. */
  totals: Record<keyof HistoryAccess, number | null>;
}

function text(json: string, key: string): string | undefined {
  try {
    const value: unknown = (JSON.parse(json) as Record<string, unknown>)[key];
    return typeof value === "string" && value !== "" ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Everything the server has on record about one member, newest first. */
export async function getMemberHistory(
  guildId: string,
  userId: string,
  access: HistoryAccess,
): Promise<MemberHistory> {
  const prisma = getPrisma();
  const latest = { take: HISTORY_LIMIT };
  const byTarget = { guildId, targetId: userId };
  // Bans and moderator actions are logged as well as recorded as cases or
  // warnings. The case says more, so the log copy is left out.
  const loggedElsewhere = { NOT: { category: "moderation" } };
  // Only userIds and executorId hold ids, and neither can contain another's.
  const raid = { guildId, details: { contains: `"${userId}"` } };

  const [cases, caseTotal, warnings, warningTotal, logs, logTotal, raids, raidTotal] = await Promise.all([
    access.cases ? prisma.modCase.findMany({ where: byTarget, orderBy: { createdAt: "desc" }, ...latest }) : [],
    access.cases ? prisma.modCase.count({ where: byTarget }) : null,
    access.warnings
      ? prisma.warning.findMany({ where: { guildId, userId }, orderBy: { createdAt: "desc" }, ...latest })
      : [],
    access.warnings ? prisma.warning.count({ where: { guildId, userId } }) : null,
    access.logs
      ? prisma.logEntry.findMany({
          where: { ...byTarget, ...loggedElsewhere },
          orderBy: { createdAt: "desc" },
          ...latest,
        })
      : [],
    access.logs ? prisma.logEntry.count({ where: { ...byTarget, ...loggedElsewhere } }) : null,
    access.security ? prisma.raidEvent.findMany({ where: raid, orderBy: { triggeredAt: "desc" }, ...latest }) : [],
    access.security ? prisma.raidEvent.count({ where: raid }) : null,
  ]);

  const entries: HistoryEntry[] = [
    ...cases.map((c) => ({
      key: `case-${c.id}`,
      kind: "cases" as const,
      type: c.action,
      number: c.number,
      moderatorId: c.moderatorId,
      reason: c.reason ?? undefined,
      at: c.createdAt,
    })),
    ...warnings.map((w) => ({
      key: `warning-${w.id}`,
      kind: "warnings" as const,
      type: "warn",
      number: w.id,
      moderatorId: w.moderatorId,
      reason: w.reason,
      at: w.createdAt,
    })),
    ...logs.map((l) => ({
      key: `log-${l.id}`,
      kind: "logs" as const,
      type: l.eventType,
      moderatorId: l.executorId ?? undefined,
      reason: text(l.content, "reason") ?? text(l.content, "content") ?? text(l.content, "after"),
      at: l.createdAt,
    })),
    ...raids.map((r) => ({
      key: `raid-${r.id}`,
      kind: "security" as const,
      type: r.eventType,
      reason: text(r.details, "reason"),
      at: r.triggeredAt,
    })),
  ];
  entries.sort((a, b) => b.at.getTime() - a.at.getTime());

  return {
    entries,
    totals: { cases: caseTotal, warnings: warningTotal, logs: logTotal, security: raidTotal },
  };
}
