import type { FastifyInstance } from "fastify";
import { getMemberHistory } from "@fluxcore/systems/moderation/history";
import { requireAuth, requireGuildAccess } from "../../shared/middleware.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { hasPermission } from "../../shared/permissions.js";

export function registerHistoryRoutes(app: FastifyInstance): void {
  // GET everything on record about one member
  app.get(
    "/api/guilds/:guildId/members/:userId/history",
    {
      // No single permission: each kind of record is left out unless the user
      // may open the page it comes from.
      preHandler: [requireAuth, requireGuildAccess],
      schema: withDocs(
        {
          params: {
            type: "object",
            properties: { guildId: { type: "string" }, userId: { type: "string", pattern: "^\\d{17,20}$" } },
            required: ["guildId", "userId"],
          },
        },
        { tag: "Moderation", response: { 200: { type: "object", additionalProperties: true } } },
      ),
    },
    async (request, reply) => {
      const { guildId, userId } = request.params as { guildId: string; userId: string };
      const can = (permission: string) => hasPermission(request.resolvedPermissions!, permission);
      const access = {
        cases: can("moderation.cases.view"),
        warnings: can("moderation.warnings.view"),
        logs: can("logging.entries.view"),
        security: can("security.events.view"),
      };
      if (!Object.values(access).includes(true)) {
        reply.code(403).send({
          error: request.t("errors:permissions.insufficientPermissions"),
          errorKey: "errors:permissions.insufficientPermissions",
        });
        return;
      }
      reply.send(await getMemberHistory(guildId, userId, access));
    },
  );
}
