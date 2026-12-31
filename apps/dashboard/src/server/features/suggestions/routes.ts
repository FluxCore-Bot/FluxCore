import type { FastifyInstance } from "fastify";
import { performBotTask } from "../../shared/botTasks.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { requireAuth, requireGuildAccess, requirePermission } from "../../shared/middleware.js";
import { gone, invalidRequest } from "../../shared/problem.js";
import {
  getSuggestionSettings,
  upsertSuggestionSettings,
} from "@fluxcore/systems/suggestions/config";
import {
  getSuggestions,
  createSuggestion,
  getSuggestion,
  deleteSuggestion,
} from "@fluxcore/systems/suggestions/persistence";
import { SUGGESTIONS_PAGE_SIZE, VALID_STATUSES } from "@fluxcore/systems/suggestions/constants";
import type { SuggestionStatus } from "@fluxcore/systems/suggestions/types";

export function registerSuggestionRoutes(app: FastifyInstance): void {
  // GET suggestions list
  app.get(
    "/api/guilds/:guildId/suggestions",
    {
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          querystring: { type: "object", properties: { page: { type: "integer", minimum: 1, default: 1 }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, sort: { type: "string" } } },
        },
        { tag: "Suggestions", response: { 200: { type: "object", additionalProperties: true } } },
      ),
      preHandler: [requireAuth, requireGuildAccess, requirePermission("suggestions.list.view")],
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { status?: string; page?: string; limit?: string };

      const status = query.status && VALID_STATUSES.includes(query.status as SuggestionStatus)
        ? (query.status as SuggestionStatus)
        : undefined;
      const page = query.page ? parseInt(query.page, 10) : 1;
      const limit = query.limit ? Math.min(parseInt(query.limit, 10), 50) : SUGGESTIONS_PAGE_SIZE;

      const result = await getSuggestions(guildId, {
        status,
        page: Number.isFinite(page) && page > 0 ? page : 1,
        limit: Number.isFinite(limit) && limit > 0 ? limit : SUGGESTIONS_PAGE_SIZE,
      });
      reply.send(result);
    },
  );

  // POST create suggestion (from dashboard)
  app.post(
    "/api/guilds/:guildId/suggestions",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("suggestions.list.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["content", "userId"],
            properties: {
              content: { type: "string", minLength: 1, maxLength: 2000 },
              userId: { type: "string", minLength: 1 },
            },
            additionalProperties: false,
          },
        },
        { tag: "Suggestions", response: { 201: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as { content: string; userId: string };

      const suggestion = await createSuggestion(guildId, body.userId, body.content);
      reply.code(201).send(suggestion);
    },
  );

  // PUT update suggestion status
  app.put(
    "/api/guilds/:guildId/suggestions/:id/status",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("suggestions.list.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["status"],
            properties: {
              status: { type: "string", enum: [...VALID_STATUSES] },
              reason: { type: "string", maxLength: 500 },
            },
            additionalProperties: false,
          },
        },
        { tag: "Suggestions", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId, id } = request.params as { guildId: string; id: string };
      const body = request.body as { status: SuggestionStatus; reason?: string };

      const suggestionId = parseInt(id, 10);
      if (!Number.isFinite(suggestionId) || suggestionId < 1) {
        reply.code(400).send(invalidRequest("Invalid suggestion ID"));
        return;
      }

      const done = await performBotTask(reply, {
        type: "suggestion.setStatus",
        guildId,
        id: suggestionId,
        status: body.status,
        userId: request.session!.userId,
        reason: body.reason,
      });
      if (done) reply.send({ ...(await getSuggestion(suggestionId, guildId)), warning: done.warning });
    },
  );

  // DELETE suggestion
  app.delete(
    "/api/guilds/:guildId/suggestions/:id",
    {
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        {
          tag: "Suggestions",
          response: { 200: { type: "object", properties: { success: { type: "boolean" } } } },
        },
      ),
      preHandler: [requireAuth, requireGuildAccess, requirePermission("suggestions.list.manage")],
    },
    async (request, reply) => {
      const { guildId, id } = request.params as { guildId: string; id: string };
      const suggestionId = parseInt(id, 10);
      if (!Number.isFinite(suggestionId) || suggestionId < 1) {
        reply.code(400).send(invalidRequest("Invalid suggestion ID"));
        return;
      }

      const deleted = await deleteSuggestion(suggestionId, guildId);
      if (!deleted) {
        reply.code(404).send(gone("Suggestion not found"));
        return;
      }

      reply.send({ success: true });
    },
  );

  // GET suggestion settings
  app.get(
    "/api/guilds/:guildId/suggestion-settings",
    {
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Suggestions", response: { 200: { type: "object", additionalProperties: true } } },
      ),
      preHandler: [requireAuth, requireGuildAccess, requirePermission("suggestions.settings.manage")],
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const settings = await getSuggestionSettings(guildId);
      reply.send(settings);
    },
  );

  // PUT update suggestion settings
  app.put(
    "/api/guilds/:guildId/suggestion-settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("suggestions.settings.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            properties: {
              enabled: { type: "boolean" },
              channelId: { type: ["string", "null"] },
              dmOnStatusChange: { type: "boolean" },
              autoThread: { type: "boolean" },
              anonymousMode: { type: "boolean" },
            },
            additionalProperties: false,
          },
        },
        { tag: "Suggestions", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as Partial<{
        enabled: boolean;
        channelId: string | null;
        dmOnStatusChange: boolean;
        autoThread: boolean;
        anonymousMode: boolean;
      }>;

      const settings = await upsertSuggestionSettings(guildId, body);
      reply.send(settings);
    },
  );
}
