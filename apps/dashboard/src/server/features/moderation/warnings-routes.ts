import type { FastifyInstance } from "fastify";
import { requireAuth, requireGuildAccess, requirePermission } from "../../shared/middleware.js";
import {
  createWarning,
  getWarnings,
  getWarningById,
  countGuildWarnings,
  deleteWarning,
  deleteAllWarnings,
} from "@fluxcore/systems/warnings/persistence";
import {
  getWarnSettings,
  upsertWarnSettings,
  getPunishments,
  addPunishment,
  removePunishment,
} from "@fluxcore/systems/warnings/config";
import { MAX_REASON_LENGTH, VALID_ESCALATION_ACTIONS } from "@fluxcore/systems/warnings/constants";
import { createDashboardAuditLog } from "../../shared/permissions.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { gone, invalidRequest, problem } from "../../shared/problem.js";

function parseIntParam(value: string): number | null {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function registerWarningRoutes(app: FastifyInstance): void {
  // GET warnings for a guild (filterable by userId)
  app.get(
    "/api/guilds/:guildId/warnings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.warnings.view")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] }, querystring: { type: "object", properties: { page: { type: "integer", minimum: 1, default: 1 }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, sort: { type: "string" } } } },
        { tag: "Warnings", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { userId?: string; page?: string; limit?: string };
      const page = query.page ? parseInt(query.page, 10) : 1;
      const limit = query.limit ? Math.min(parseInt(query.limit, 10), 50) : 10;

      const result = await getWarnings(
        guildId,
        query.userId || undefined,
        Number.isFinite(page) && page > 0 ? page : 1,
        Number.isFinite(limit) && limit > 0 ? limit : 10,
      );
      // The page's total must not change when the list is filtered.
      const serverTotal = query.userId ? await countGuildWarnings(guildId) : result.total;
      reply.send({ ...result, serverTotal });
    },
  );

  // POST create a warning
  app.post(
    "/api/guilds/:guildId/warnings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.warnings.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["userId", "reason"],
            properties: {
              userId: { type: "string", minLength: 1 },
              reason: { type: "string", minLength: 1, maxLength: MAX_REASON_LENGTH },
            },
            additionalProperties: false,
          },
        },
        { tag: "Warnings", response: { 201: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as { userId: string; reason: string };

      const warning = await createWarning({
        guildId,
        userId: body.userId,
        moderatorId: request.session!.userId,
        reason: body.reason,
      });

      reply.code(201).send(warning);
    },
  );

  // DELETE a specific warning
  app.delete(
    "/api/guilds/:guildId/warnings/:warningId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.warnings.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        {
          tag: "Warnings",
          response: { 200: { type: "object", properties: { success: { type: "boolean" } } } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, warningId } = request.params as { guildId: string; warningId: string };
      const id = parseIntParam(warningId);
      if (id === null) {
        reply.code(400).send(invalidRequest("Invalid warning ID"));
        return;
      }
      const warning = await getWarningById(id, guildId);
      if (!warning) {
        reply.code(404).send(gone("Warning not found"));
        return;
      }
      await deleteWarning(id, guildId);

      // The warning is gone now, so this is the only record of it.
      await createDashboardAuditLog({
        guildId,
        userId: request.session!.userId,
        username: request.session!.username,
        action: "moderation.warning.delete",
        targetType: "warning",
        targetId: `#${id}`,
        details: {
          targetId: warning.userId,
          moderatorId: warning.moderatorId,
          reason: warning.reason,
          createdAt: warning.createdAt,
        },
      });
      reply.send({ success: true });
    },
  );

  // DELETE all warnings for a user
  app.delete(
    "/api/guilds/:guildId/warnings/user/:userId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.warnings.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        {
          tag: "Warnings",
          response: {
            200: {
              type: "object",
              properties: { success: { type: "boolean" }, count: { type: "integer" } },
            },
          },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, userId } = request.params as { guildId: string; userId: string };
      const deleted = await deleteAllWarnings(guildId, userId);
      const count = deleted.length;
      if (count > 0) {
        await createDashboardAuditLog({
          guildId,
          userId: request.session!.userId,
          username: request.session!.username,
          action: "moderation.warning.delete_all",
          targetType: "member",
          targetId: userId,
          details: {
            count,
            warnings: deleted.map(({ id, moderatorId, reason, createdAt }) => ({ id, moderatorId, reason, createdAt })),
          },
        });
      }
      reply.send({ success: true, count });
    },
  );

  // GET punishment config
  app.get(
    "/api/guilds/:guildId/warn-punishments",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.punishments.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Warnings", response: { 200: { type: "array", items: { type: "object", additionalProperties: true } } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const punishments = await getPunishments(guildId);
      reply.send(punishments);
    },
  );

  // POST add punishment threshold
  app.post(
    "/api/guilds/:guildId/warn-punishments",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.punishments.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["threshold", "action"],
            properties: {
              threshold: { type: "integer", minimum: 1 },
              action: { type: "string", enum: [...VALID_ESCALATION_ACTIONS] },
              duration: { type: ["integer", "null"], minimum: 1 },
            },
            additionalProperties: false,
          },
        },
        { tag: "Warnings", response: { 201: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as { threshold: number; action: string; duration?: number | null };

      try {
        const punishment = await addPunishment(guildId, body.threshold, body.action, body.duration);
        reply.code(201).send(punishment);
      } catch {
        reply.code(400).send(problem("errors:resources.duplicate", "A punishment at this threshold already exists"));
      }
    },
  );

  // DELETE a punishment
  app.delete(
    "/api/guilds/:guildId/warn-punishments/:id",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.punishments.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        {
          tag: "Warnings",
          response: { 200: { type: "object", properties: { success: { type: "boolean" } } } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, id } = request.params as { guildId: string; id: string };
      const punishmentId = parseIntParam(id);
      if (punishmentId === null) {
        reply.code(400).send(invalidRequest("Invalid punishment ID"));
        return;
      }
      await removePunishment(punishmentId, guildId);
      reply.send({ success: true });
    },
  );

  // GET warn settings
  app.get(
    "/api/guilds/:guildId/warn-settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.punishments.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Warnings", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const settings = await getWarnSettings(guildId);
      reply.send(settings);
    },
  );

  // PUT update warn settings
  app.put(
    "/api/guilds/:guildId/warn-settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.punishments.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            properties: {
              dmOnWarn: { type: "boolean" },
              reasonRequired: { type: "boolean" },
            },
            additionalProperties: false,
          },
        },
        { tag: "Warnings", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as {
        dmOnWarn?: boolean;
        reasonRequired?: boolean;
      };

      const update: Record<string, unknown> = {};
      if (body.dmOnWarn !== undefined) update.dmOnWarn = body.dmOnWarn;
      if (body.reasonRequired !== undefined) update.reasonRequired = body.reasonRequired;

      const settings = await upsertWarnSettings(guildId, update);
      reply.send(settings);
    },
  );
}
