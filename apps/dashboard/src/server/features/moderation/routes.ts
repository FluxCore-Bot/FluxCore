import type { FastifyInstance } from "fastify";
import { requireAuth, requireGuildAccess, requirePermission } from "../../shared/middleware.js";
import {
  getModCases,
  getModCaseById,
  getModCaseStats,
  updateModCase,
  deleteModCase,
  getModSettings,
  upsertModSettings,
} from "@fluxcore/systems/moderation/persistence";
import { VALID_MOD_ACTIONS, MAX_REASON_LENGTH, CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import { createDashboardAuditLog } from "../../shared/permissions.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { gone, invalidRequest, problem } from "../../shared/problem.js";

function parseIntParam(value: string): number | null {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Undefined if absent, null if it is not a date. */
function parseDateParam(value: string | undefined): Date | null | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function registerModerationRoutes(app: FastifyInstance): void {
  // GET /api/guilds/:guildId/cases — list cases
  app.get(
    "/api/guilds/:guildId/cases",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.cases.view")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] }, querystring: { type: "object", properties: { page: { type: "integer", minimum: 1, default: 1 }, limit: { type: "integer", minimum: 1, maximum: 100, default: CASES_PER_PAGE }, userId: { type: "string" }, moderatorId: { type: "string" }, action: { type: "string" }, from: { type: "string" }, to: { type: "string" }, order: { type: "string", enum: ["asc", "desc"] } } } },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as {
        userId?: string;
        moderatorId?: string;
        action?: string;
        from?: string;
        to?: string;
        order?: "asc" | "desc";
        page?: string;
        limit?: string;
      };

      const page = query.page ? parseInt(query.page, 10) : 1;
      const limit = query.limit ? parseInt(query.limit, 10) : CASES_PER_PAGE;

      if (query.action && !VALID_MOD_ACTIONS.includes(query.action as (typeof VALID_MOD_ACTIONS)[number])) {
        reply.code(400).send(invalidRequest("Invalid action filter"));
        return;
      }

      const from = parseDateParam(query.from);
      const to = parseDateParam(query.to);
      if (from === null || to === null) {
        reply.code(400).send(invalidRequest("Invalid date filter"));
        return;
      }

      const result = await getModCases(guildId, {
        targetId: query.userId,
        moderatorId: query.moderatorId,
        action: query.action,
        from,
        to,
        order: query.order,
        page: Number.isFinite(page) && page > 0 ? page : 1,
        limit: Number.isFinite(limit) && limit > 0 && limit <= 50 ? limit : CASES_PER_PAGE,
      });

      reply.send(result);
    },
  );

  // GET /api/guilds/:guildId/cases/stats — guild-wide totals
  app.get(
    "/api/guilds/:guildId/cases/stats",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.cases.view")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      reply.send(await getModCaseStats(guildId));
    },
  );

  // GET /api/guilds/:guildId/cases/:caseId — get single case
  app.get(
    "/api/guilds/:guildId/cases/:caseId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.cases.view")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId, caseId } = request.params as { guildId: string; caseId: string };
      const caseIdNum = parseIntParam(caseId);
      if (caseIdNum === null) {
        reply.code(400).send(invalidRequest("Invalid case ID"));
        return;
      }

      const modCase = await getModCaseById(caseIdNum, guildId);
      if (!modCase) {
        reply.code(404).send(gone("Case not found"));
        return;
      }

      reply.send(modCase);
    },
  );

  // PUT /api/guilds/:guildId/cases/:caseId — edit reason
  app.put(
    "/api/guilds/:guildId/cases/:caseId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.cases.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["reason"],
            properties: {
              reason: { type: "string", minLength: 1, maxLength: MAX_REASON_LENGTH },
            },
            additionalProperties: false,
          },
        },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId, caseId } = request.params as { guildId: string; caseId: string };
      const body = request.body as { reason: string };

      const caseIdNum = parseIntParam(caseId);
      if (caseIdNum === null) {
        reply.code(400).send(invalidRequest("Invalid case ID"));
        return;
      }

      const reason = body.reason.trim();
      if (!reason) {
        reply.code(400).send(problem("moderation:editDialog.required", "A reason is required"));
        return;
      }

      const updated = await updateModCase(caseIdNum, guildId, {
        reason,
        editorId: request.session!.userId,
      });
      if (!updated) {
        reply.code(404).send(gone("Case not found"));
        return;
      }
      reply.send(updated);
    },
  );

  // DELETE /api/guilds/:guildId/cases/:caseId — delete case
  app.delete(
    "/api/guilds/:guildId/cases/:caseId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.cases.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        {
          tag: "Moderation",
          response: { 200: { type: "object", properties: { success: { type: "boolean" } } } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, caseId } = request.params as { guildId: string; caseId: string };
      const caseIdNum = parseIntParam(caseId);
      if (caseIdNum === null) {
        reply.code(400).send(invalidRequest("Invalid case ID"));
        return;
      }

      const modCase = await getModCaseById(caseIdNum, guildId);
      const result = await deleteModCase(caseIdNum, guildId);
      if (result === "not_found") {
        reply.code(404).send(gone("Case not found"));
        return;
      }
      if (result === "active_tempban") {
        reply.code(409).send(problem("moderation:deleteDialog.blockedDesc", "This tempban is still active. Deleting its case would make the ban permanent."));
        return;
      }

      // The case and its edit history are gone now, so this is the only record.
      await createDashboardAuditLog({
        guildId,
        userId: request.session!.userId,
        username: request.session!.username,
        action: "moderation.case.delete",
        targetType: "case",
        targetId: `#${modCase?.number ?? caseIdNum}`,
        details: {
          action: modCase?.action,
          targetId: modCase?.targetId,
          moderatorId: modCase?.moderatorId,
          reason: modCase?.reason,
          createdAt: modCase?.createdAt,
        },
      });

      reply.send({ success: true });
    },
  );

  // GET /api/guilds/:guildId/mod-settings
  app.get(
    "/api/guilds/:guildId/mod-settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.settings.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const settings = await getModSettings(guildId);
      reply.send(settings);
    },
  );

  // PUT /api/guilds/:guildId/mod-settings
  app.put(
    "/api/guilds/:guildId/mod-settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("moderation.settings.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            properties: {
              dmOnPunishment: { type: "boolean" },
              modLogChannelId: { type: ["string", "null"] },
            },
            additionalProperties: false,
          },
        },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as {
        dmOnPunishment?: boolean;
        modLogChannelId?: string | null;
      };

      const update: Record<string, unknown> = {};
      if (body.dmOnPunishment !== undefined) update.dmOnPunishment = body.dmOnPunishment;
      if (body.modLogChannelId !== undefined) update.modLogChannelId = body.modLogChannelId;

      const settings = await upsertModSettings(guildId, update);
      reply.send(settings);
    },
  );
}
