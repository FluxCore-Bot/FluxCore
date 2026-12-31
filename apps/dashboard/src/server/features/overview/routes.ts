import type { FastifyInstance } from "fastify";
import { getOverviewCounts } from "@fluxcore/systems/overview";
import { requireAuth, requireGuildAccess } from "../../shared/middleware.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { hasPermission } from "../../shared/permissions.js";

export function registerOverviewRoutes(app: FastifyInstance): void {
  // GET what may need the staff's attention
  app.get(
    "/api/guilds/:guildId/overview",
    {
      // Everyone lands here, so nothing is required to open it. Each count is
      // null unless the user may open the page it comes from.
      preHandler: [requireAuth, requireGuildAccess],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        { tag: "Overview", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const can = (permission: string) => hasPermission(request.resolvedPermissions!, permission);
      reply.send(
        await getOverviewCounts(guildId, {
          tickets: can("tickets.list.view"),
          suggestions: can("suggestions.list.view"),
          cases: can("moderation.cases.view"),
          warnings: can("moderation.warnings.view"),
          security: can("security.events.view"),
          rules: can("actions.analytics.view"),
        }),
      );
    },
  );
}
