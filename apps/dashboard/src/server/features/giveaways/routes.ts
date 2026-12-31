import type { FastifyInstance } from "fastify";
import { performBotTask } from "../../shared/botTasks.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { requireAuth, requireGuildAccess, requirePermission } from "../../shared/middleware.js";
import { rateLimits } from "../../shared/rateLimit.js";
import { gone, invalidRequest, problem } from "../../shared/problem.js";
import {
  createGiveaway,
  getGiveaway,
  listGiveaways,
} from "@fluxcore/systems/giveaways/persistence";
import { rerollWinners } from "@fluxcore/systems/giveaways/winner";
import {
  GIVEAWAY_PAGE_SIZE,
  MAX_WINNERS,
  MAX_PRIZE_LENGTH,
  MAX_ACTIVE_GIVEAWAYS,
} from "@fluxcore/systems/giveaways/constants";
import { getActiveGiveawayCount } from "@fluxcore/systems/giveaways/persistence";

function parseIntParam(value: string): number | null {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function registerGiveawayRoutes(app: FastifyInstance): void {
  // GET list giveaways
  app.get(
    "/api/guilds/:guildId/giveaways",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("giveaways.list.view")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] }, querystring: { type: "object", properties: { page: { type: "integer", minimum: 1, default: 1 }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, sort: { type: "string" } } } }, { tag: "Giveaways", response: { 200: { type: "object", additionalProperties: true } } }),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { active?: string; page?: string; limit?: string };

      const active = query.active === "true" ? true : query.active === "false" ? false : undefined;
      const page = query.page ? parseInt(query.page, 10) : 1;
      const limit = query.limit
        ? Math.min(parseInt(query.limit, 10), 50)
        : GIVEAWAY_PAGE_SIZE;

      const result = await listGiveaways(guildId, {
        active,
        page: Number.isFinite(page) && page > 0 ? page : 1,
        limit: Number.isFinite(limit) && limit > 0 ? limit : GIVEAWAY_PAGE_SIZE,
      });

      reply.send(result);
    },
  );

  // POST create giveaway
  app.post(
    "/api/guilds/:guildId/giveaways",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("giveaways.list.manage")],
      config: rateLimits.create,
      schema: withDocs({
        params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
        body: {
          type: "object",
          required: ["channelId", "prize", "winners", "durationMs"],
          properties: {
            channelId: { type: "string", minLength: 1 },
            prize: { type: "string", minLength: 1, maxLength: MAX_PRIZE_LENGTH },
            winners: { type: "integer", minimum: 1, maximum: MAX_WINNERS },
            durationMs: { type: "integer", minimum: 60000 }, // min 1 minute
            requiredRoleIds: {
              type: "array",
              items: { type: "string" },
            },
          },
          additionalProperties: false,
        },
      }, { tag: "Giveaways", response: { 201: { type: "object", additionalProperties: true } } }),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as {
        channelId: string;
        prize: string;
        winners: number;
        durationMs: number;
        requiredRoleIds?: string[];
      };

      // Check active giveaway limit
      const activeCount = await getActiveGiveawayCount(guildId);
      if (activeCount >= MAX_ACTIVE_GIVEAWAYS) {
        reply.code(400).send(problem("errors:limits.reached", `Maximum of ${MAX_ACTIVE_GIVEAWAYS} active giveaways reached`, { max: MAX_ACTIVE_GIVEAWAYS }));
        return;
      }

      const session = (request as unknown as Record<string, unknown>).session as {
        userId: string;
      };

      const endsAt = new Date(Date.now() + body.durationMs);
      const giveaway = await createGiveaway({
        guildId,
        channelId: body.channelId,
        hostId: session.userId,
        prize: body.prize,
        winners: body.winners,
        endsAt,
        requiredRoleIds: body.requiredRoleIds,
      });

      reply.code(201).send(giveaway);
    },
  );

  // PUT end giveaway early
  app.put(
    "/api/guilds/:guildId/giveaways/:id/end",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("giveaways.list.manage")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, { tag: "Giveaways", response: { 200: { type: "object", additionalProperties: true } } }),
    },
    async (request, reply) => {
      const { guildId, id } = request.params as { guildId: string; id: string };
      const giveawayId = parseIntParam(id);
      if (giveawayId === null) {
        reply.code(400).send(invalidRequest("Invalid giveaway ID"));
        return;
      }

      const giveaway = await getGiveaway(giveawayId, guildId);
      if (!giveaway) {
        reply.code(404).send(gone("Giveaway not found"));
        return;
      }

      if (giveaway.ended) {
        reply.code(400).send(problem("errors:bot.notAllowedNow", "Giveaway has already ended"));
        return;
      }

      const done = await performBotTask(reply, { type: "giveaway.end", guildId, id: giveawayId });
      if (done) reply.send({ ...(await getGiveaway(giveawayId, guildId)), warning: done.warning });
    },
  );

  // POST reroll giveaway
  app.post(
    "/api/guilds/:guildId/giveaways/:id/reroll",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("giveaways.list.manage")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, { tag: "Giveaways", response: { 200: { type: "object", additionalProperties: true } } }),
    },
    async (request, reply) => {
      const { guildId, id } = request.params as { guildId: string; id: string };
      const giveawayId = parseIntParam(id);
      if (giveawayId === null) {
        reply.code(400).send(invalidRequest("Invalid giveaway ID"));
        return;
      }

      const giveaway = await getGiveaway(giveawayId, guildId);
      if (!giveaway) {
        reply.code(404).send(gone("Giveaway not found"));
        return;
      }

      if (!giveaway.ended) {
        reply.code(400).send(problem("errors:bot.notAllowedNow", "Giveaway has not ended yet"));
        return;
      }

      if (rerollWinners(giveaway).length === 0) {
        reply.code(400).send(problem("errors:giveaways.noEntrants", "No eligible entrants remaining for reroll"));
        return;
      }

      const done = await performBotTask(reply, { type: "giveaway.reroll", guildId, id: giveawayId });
      if (done) reply.send({ ...(await getGiveaway(giveawayId, guildId)), warning: done.warning });
    },
  );
}
