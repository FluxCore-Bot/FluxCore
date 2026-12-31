import { getPrisma } from "@fluxcore/database";
import type {
  ModCase,
  ModCaseFilters,
  ModCaseWithEdits,
  ModCaseStats,
  ModGuildSettings,
  CreateModCaseInput,
  DeleteModCaseResult,
  UnbanFailure,
} from "./types.js";
import { CASES_PER_PAGE } from "./constants.js";

export async function createModCase(input: CreateModCaseInput): Promise<ModCase> {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    // One atomic upsert, so two commands at once cannot get the same number.
    const { last } = await tx.modCaseCounter.upsert({
      where: { guildId: input.guildId },
      create: { guildId: input.guildId, last: 1 },
      update: { last: { increment: 1 } },
    });
    const row = await tx.modCase.create({
      data: {
        number: last,
        guildId: input.guildId,
        targetId: input.targetId,
        moderatorId: input.moderatorId,
        action: input.action,
        reason: input.reason ?? null,
        duration: input.duration ?? null,
        expiresAt: input.expiresAt ?? null,
      },
    });
    return row as ModCase;
  });
}

export async function getModCases(
  guildId: string,
  filters?: ModCaseFilters,
): Promise<{ cases: ModCaseWithEdits[]; total: number }> {
  const prisma = getPrisma();
  const page = filters?.page ?? 1;
  const limit = filters?.limit ?? CASES_PER_PAGE;

  const where: Record<string, unknown> = { guildId };
  if (filters?.targetId) where.targetId = filters.targetId;
  if (filters?.moderatorId) where.moderatorId = filters.moderatorId;
  if (filters?.action) where.action = filters.action;
  if (filters?.from || filters?.to) where.createdAt = { gte: filters.from, lt: filters.to };
  const order = filters?.order ?? "desc";

  const [cases, total] = await Promise.all([
    prisma.modCase.findMany({
      where,
      // The id breaks ties, so cases created together cannot swap pages.
      orderBy: [{ createdAt: order }, { id: order }],
      include: { edits: { orderBy: { id: "desc" } } },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.modCase.count({ where }),
  ]);

  return { cases: cases as ModCaseWithEdits[], total };
}

/** Find a case by the number staff see. */
export async function getModCaseByNumber(number: number, guildId: string): Promise<ModCase | null> {
  const prisma = getPrisma();
  const row = await prisma.modCase.findUnique({ where: { guildId_number: { guildId, number } } });
  return (row as ModCase) ?? null;
}

export async function getModCaseById(id: number, guildId: string): Promise<ModCase | null> {
  const prisma = getPrisma();
  const row = await prisma.modCase.findFirst({ where: { id, guildId } });
  return (row as ModCase) ?? null;
}

/**
 * Correct a case's reason, keeping what it said before and who changed it.
 * Returns null if the case is not in this guild.
 */
export async function updateModCase(
  id: number,
  guildId: string,
  { reason, editorId }: { reason: string; editorId: string },
): Promise<ModCase | null> {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.modCase.findFirst({ where: { id, guildId } });
    if (!existing) return null;
    if (existing.reason === reason) return existing as ModCase;

    await tx.modCaseEdit.create({
      data: { caseId: id, editorId, previousReason: existing.reason },
    });
    return (await tx.modCase.update({ where: { id }, data: { reason } })) as ModCase;
  });
}

/** Guild-wide case totals, independent of any list filter or page. */
export async function getModCaseStats(guildId: string): Promise<ModCaseStats> {
  const prisma = getPrisma();
  const now = Date.now();
  const [total, activeTempbans, last24h] = await Promise.all([
    prisma.modCase.count({ where: { guildId } }),
    prisma.modCase.count({ where: { guildId, action: "tempban", active: true } }),
    prisma.modCase.count({
      where: { guildId, createdAt: { gte: new Date(now - 24 * 60 * 60 * 1000) } },
    }),
  ]);
  return { total, activeTempbans, last24h };
}

/**
 * Delete a case, refusing while it is an active tempban.
 *
 * The tempban scheduler finds bans to lift through this row, so deleting it
 * early would silently turn a temporary ban into a permanent one. The guard is
 * part of the DELETE itself rather than a prior read, so it cannot race.
 */
export async function deleteModCase(id: number, guildId: string): Promise<DeleteModCaseResult> {
  const prisma = getPrisma();
  const { count } = await prisma.modCase.deleteMany({
    where: { id, guildId, NOT: { action: "tempban", active: true } },
  });
  if (count > 0) return "deleted";
  const remaining = await prisma.modCase.findFirst({ where: { id, guildId } });
  return remaining ? "active_tempban" : "not_found";
}

/** Tempbans that are due to be lifted, leaving out those waiting for a retry. */
export async function getExpiredTempbans(): Promise<ModCase[]> {
  const prisma = getPrisma();
  const now = new Date();
  const rows = await prisma.modCase.findMany({
    where: {
      action: "tempban",
      active: true,
      expiresAt: { lte: now },
      OR: [{ unbanRetryAt: null }, { unbanRetryAt: { lte: now } }],
    },
  });
  return rows as ModCase[];
}

export async function deactivateModCase(id: number): Promise<void> {
  const prisma = getPrisma();
  await prisma.modCase.update({
    where: { id },
    data: { active: false },
  });
}

/**
 * Record a failed attempt to lift a tempban: schedule a retry, or give up and
 * close the case. Returns false, changing nothing, if this attempt was already
 * recorded or the case was closed meanwhile (checks can overlap when slow).
 */
export async function recordUnbanFailure(
  modCase: Pick<ModCase, "id" | "unbanAttempts">,
  { error, retryAt }: UnbanFailure,
): Promise<boolean> {
  const prisma = getPrisma();
  const { count } = await prisma.modCase.updateMany({
    where: { id: modCase.id, active: true, unbanAttempts: modCase.unbanAttempts },
    data: {
      unbanAttempts: modCase.unbanAttempts + 1,
      unbanError: error,
      unbanRetryAt: retryAt,
      ...(retryAt === null && { active: false, unbanFailedAt: new Date() }),
    },
  });
  return count > 0;
}

export async function getModSettings(guildId: string): Promise<ModGuildSettings> {
  const prisma = getPrisma();
  const row = await prisma.modGuildSettings.findUnique({ where: { guildId } });
  if (row) return row as ModGuildSettings;
  return { guildId, dmOnPunishment: true, modLogChannelId: null };
}

export async function upsertModSettings(
  guildId: string,
  data: Partial<Omit<ModGuildSettings, "guildId">>,
): Promise<ModGuildSettings> {
  const prisma = getPrisma();
  const row = await prisma.modGuildSettings.upsert({
    where: { guildId },
    create: {
      guildId,
      dmOnPunishment: data.dmOnPunishment ?? true,
      modLogChannelId: data.modLogChannelId ?? null,
    },
    update: data,
  });
  return row as ModGuildSettings;
}
