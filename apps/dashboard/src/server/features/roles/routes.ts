import type { FastifyInstance } from "fastify";
import { askBot } from "@fluxcore/systems/bridge/client";
import { botFailure, performBotTask } from "../../shared/botTasks.js";
import { withDocs } from "../../shared/openapi-schemas.js";
import { requireAuth, requireGuildAccess, requirePermission } from "../../shared/middleware.js";
import { gone, invalidRequest, problem } from "../../shared/problem.js";
import {
  getRolePanels,
  getRolePanel,
  createRolePanel,
  updateRolePanel,
  deleteRolePanel,
} from "@fluxcore/systems/rolePanel/persistence";
import {
  MAX_ROLES_PER_PANEL,
  VALID_PANEL_TYPES,
  VALID_PANEL_MODES,
} from "@fluxcore/systems/rolePanel/constants";

function parseIntParam(value: string): number | null {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function registerRolePanelRoutes(app: FastifyInstance): void {
  // GET all panels for a guild
  app.get(
    "/api/guilds/:guildId/role-panels",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("roles.panels.view")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, { tag: "RolePanels", response: { 200: { type: "array", items: {} } } }),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const panels = await getRolePanels(guildId);
      reply.send(panels);
    },
  );

  // POST create a panel
  app.post(
    "/api/guilds/:guildId/role-panels",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("roles.panels.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["name", "type", "channelId"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 100 },
              type: { type: "string", enum: [...VALID_PANEL_TYPES] },
              mode: { type: "string", enum: [...VALID_PANEL_MODES] },
              channelId: { type: "string", minLength: 1 },
              embed: { type: "string" },
              roles: {
                type: "array",
                maxItems: MAX_ROLES_PER_PANEL,
                items: {
                  type: "object",
                  required: ["roleId", "label"],
                  properties: {
                    roleId: { type: "string", minLength: 1 },
                    label: { type: "string", minLength: 1, maxLength: 80 },
                    emoji: { type: "string" },
                    description: { type: "string", maxLength: 100 },
                    style: { type: "integer", minimum: 1, maximum: 4 },
                  },
                  additionalProperties: false,
                },
              },
              maxRoles: { type: ["integer", "null"], minimum: 1 },
              minRoles: { type: ["integer", "null"], minimum: 0 },
            },
            additionalProperties: false,
          },
        },
        {
          tag: "RolePanels",
          response: {
            201: {
              type: "object",
              properties: {
                id: { type: "integer" },
                guildId: { type: "string" },
                channelId: { type: "string" },
                name: { type: "string" },
                type: { type: "string" },
                mode: { type: "string" },
                embed: { type: ["string", "null"] },
                roles: { type: "array", items: {} },
                maxRoles: { type: ["integer", "null"] },
                minRoles: { type: ["integer", "null"] },
                createdBy: { type: "string" },
              },
            },
          },
        },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as {
        name: string;
        type: string;
        mode?: string;
        channelId: string;
        embed?: string;
        roles?: Array<{
          roleId: string;
          label: string;
          emoji?: string;
          description?: string;
          style?: number;
        }>;
        maxRoles?: number;
        minRoles?: number;
      };

      const panel = await createRolePanel({
        guildId,
        channelId: body.channelId,
        name: body.name,
        type: body.type as "reaction" | "button" | "dropdown",
        mode: (body.mode as "toggle" | "unique" | "verify") ?? "toggle",
        embed: body.embed,
        roles: body.roles,
        maxRoles: body.maxRoles,
        minRoles: body.minRoles,
        createdBy: request.session!.userId,
      });

      reply.code(201).send(panel);
    },
  );

  // PUT update a panel
  app.put(
    "/api/guilds/:guildId/role-panels/:panelId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("roles.panels.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            properties: {
              name: { type: "string", minLength: 1, maxLength: 100 },
              type: { type: "string", enum: [...VALID_PANEL_TYPES] },
              mode: { type: "string", enum: [...VALID_PANEL_MODES] },
              channelId: { type: "string", minLength: 1 },
              embed: { type: "string" },
              roles: {
                type: "array",
                maxItems: MAX_ROLES_PER_PANEL,
                items: {
                  type: "object",
                  required: ["roleId", "label"],
                  properties: {
                    roleId: { type: "string", minLength: 1 },
                    label: { type: "string", minLength: 1, maxLength: 80 },
                    emoji: { type: "string" },
                    description: { type: "string", maxLength: 100 },
                    style: { type: "integer", minimum: 1, maximum: 4 },
                  },
                  additionalProperties: false,
                },
              },
              maxRoles: { type: ["integer", "null"], minimum: 1 },
              minRoles: { type: ["integer", "null"], minimum: 0 },
            },
            additionalProperties: false,
          },
        },
        {
          tag: "RolePanels",
          response: {
            200: {
              type: "object",
              properties: {
                id: { type: "integer" },
                guildId: { type: "string" },
                channelId: { type: "string" },
                name: { type: "string" },
                type: { type: "string" },
                mode: { type: "string" },
                embed: { type: ["string", "null"] },
                roles: { type: "array", items: {} },
                maxRoles: { type: ["integer", "null"] },
                minRoles: { type: ["integer", "null"] },
                createdBy: { type: "string" },
                warning: { type: "string" },
              },
            },
          },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, panelId } = request.params as { guildId: string; panelId: string };
      const id = parseIntParam(panelId);
      if (id === null) {
        reply.code(400).send(invalidRequest("Invalid panel ID"));
        return;
      }

      const body = request.body as {
        name?: string;
        type?: string;
        mode?: string;
        channelId?: string;
        embed?: string;
        roles?: Array<{
          roleId: string;
          label: string;
          emoji?: string;
          description?: string;
          style?: number;
        }>;
        maxRoles?: number | null;
        minRoles?: number | null;
      };

      const updated = await updateRolePanel(id, guildId, {
        name: body.name,
        channelId: body.channelId,
        type: body.type as "reaction" | "button" | "dropdown" | undefined,
        mode: body.mode as "toggle" | "unique" | "verify" | undefined,
        embed: body.embed,
        roles: body.roles,
        maxRoles: body.maxRoles,
        minRoles: body.minRoles,
      });

      if (!updated) {
        reply.code(404).send(gone("Panel not found"));
        return;
      }

      // Members see the posted message, so an edit has to reach it too.
      const synced = updated.messageId
        ? await askBot({ type: "rolePanel.refresh", guildId, id })
        : null;
      reply.send({
        ...updated,
        ...(synced && !synced.ok && { warning: botFailure(synced.reason).errorKey }),
      });
    },
  );

  // DELETE a panel
  app.delete(
    "/api/guilds/:guildId/role-panels/:panelId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("roles.panels.manage")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, { tag: "RolePanels", response: { 200: { type: "object", properties: { success: { type: "boolean" } } } } }),
    },
    async (request, reply) => {
      const { guildId, panelId } = request.params as { guildId: string; panelId: string };
      const id = parseIntParam(panelId);
      if (id === null) {
        reply.code(400).send(invalidRequest("Invalid panel ID"));
        return;
      }

      const deleted = await deleteRolePanel(id, guildId);
      if (!deleted) {
        reply.code(404).send(gone("Panel not found"));
        return;
      }

      reply.send({ success: true });
    },
  );

  // POST send/resend panel message
  app.post(
    "/api/guilds/:guildId/role-panels/:panelId/send",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("roles.panels.manage")],
      schema: withDocs(
        { params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } },
        {
          tag: "RolePanels",
          response: {
            200: {
              type: "object",
              properties: {
                success: { type: "boolean" },
                channelId: { type: "string" },
                warning: { type: "string" },
              },
            },
          },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, panelId } = request.params as { guildId: string; panelId: string };
      const id = parseIntParam(panelId);
      if (id === null) {
        reply.code(400).send(invalidRequest("Invalid panel ID"));
        return;
      }

      const panel = await getRolePanel(id);
      if (!panel || panel.guildId !== guildId) {
        reply.code(404).send(gone("Panel not found"));
        return;
      }

      if (panel.roles.length === 0) {
        reply.code(400).send(problem("errors:bot.nothingToSend", "Panel has no roles configured"));
        return;
      }

      const done = await performBotTask(reply, { type: "rolePanel.publish", guildId, id });
      if (done) reply.send({ success: true, ...done });
    },
  );
}
