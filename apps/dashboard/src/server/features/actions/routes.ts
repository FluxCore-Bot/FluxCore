import type { FastifyInstance } from "fastify";
import { withDocs } from "../../shared/openapi-schemas.js";
import { requireAuth, requireGuildAccess, requirePermission } from "../../shared/middleware.js";
import {
  createRule,
  updateRule,
  deleteRule,
  getRulesByGuild,
  countRules,
  getLogPage,
  getAnalytics,
  getLastFiredByGuild,
  bulkUpdateRules,
  bulkDeleteRules,
  getRuleAnalytics,
  notifyCacheInvalidation,
} from "@fluxcore/systems/actions/persistence";
import {
  fetchGuildSettings,
  setGuildSettings,
} from "@fluxcore/systems/actions/config";
import {
  EVENT_TYPES,
  ACTION_TYPES,
  MAX_ACTIONS_PER_RULE,
  ACTION_TYPE_FIELDS,
  EVENT_TYPE_VARIABLES,
  TEMPLATE_VARIABLES,
  EVENT_CONDITION_SUPPORT,
  isSafeRuleName,
} from "@fluxcore/systems/actions/constants";
import type { ActionEventType, ActionType, RuleStep } from "@fluxcore/systems/actions/types";
import { channelExistsInGuild } from "../../shared/discordApi.js";
import { gone, invalidRequest, problem, type Problem } from "../../shared/problem.js";
import { logger } from "@fluxcore/utils";

const validEventTypes = new Set(Object.keys(EVENT_TYPES));
const validActionTypes = new Set(Object.keys(ACTION_TYPES));

const MAX_BULK_RULE_IDS = 50;

interface RuleRequestBody {
  name?: string;
  eventType?: string;
  actions?: Array<{ type: string; [key: string]: unknown }>;
  steps?: Array<{ id: string; type: string; [key: string]: unknown }>;
  entryStepId?: string;
  conditions?: Record<string, string[]>;
  priority?: number;
  enabled?: boolean;
}

/** Walks a dotted descriptor key (e.g. `webhook.url`) into an action config. */
function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  let current: unknown = obj;
  for (const part of path.split(".")) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/**
 * Checks one action against ACTION_TYPE_FIELDS — the same descriptor list the
 * dashboard renders its form from, so the client and the API cannot drift.
 *
 * An action missing a required field can never execute: the bot has no channel
 * to post to, no role to add. Letting it through produces a rule that looks
 * healthy in the list and silently never fires. The client blocks this too, but
 * the client is not the gate — `rules.tsx` re-POSTs stored action lists on the
 * Undo-delete and Duplicate paths without revalidating, and the API is reachable
 * by any script.
 *
 * Returns what is wrong, or null when the action is valid.
 */
function validateActionConfig(action: { type: string; [key: string]: unknown }): Problem | null {
  if (!validActionTypes.has(action.type)) {
    return invalidRequest(`Invalid action type: ${action.type}`);
  }

  for (const field of ACTION_TYPE_FIELDS[action.type as ActionType] ?? []) {
    if (!field.required) continue;
    const value = getNestedValue(action, field.key);
    if (
      value === undefined ||
      value === null ||
      (typeof value === "string" && value.trim() === "")
    ) {
      return problem("rules:ruleList.misconfiguredHint", `${action.type}: ${field.label} is required`);
    }
  }

  if (action.type === "sendWebhook") {
    const webhook = action.webhook as { url?: string } | undefined;
    try {
      const url = new URL(webhook!.url!);
      if (url.protocol !== "https:") {
        return problem("errors:validation.webhookUrl", "Webhook URL must use HTTPS");
      }
    } catch {
      return problem("errors:validation.webhookUrl", "Invalid webhook URL");
    }
  }

  return null;
}

const CONDITION_KEYS = new Set([
  "channelIds", "roleIds", "userIds",
  "excludeChannelIds", "excludeRoleIds", "excludeUserIds",
]);
const SNOWFLAKE = /^\d{17,20}$/;

/**
 * Trigger conditions were stored verbatim — any key, any value. A malformed id
 * can never match anything, so the rule silently never fires, and unknown keys
 * accumulate in the database forever.
 */
function validateConditions(conditions: RuleRequestBody["conditions"]): Problem | null {
  if (conditions === undefined) return null;
  if (typeof conditions !== "object" || conditions === null || Array.isArray(conditions)) {
    return invalidRequest("Conditions must be an object");
  }
  for (const [key, value] of Object.entries(conditions)) {
    if (!CONDITION_KEYS.has(key)) {
      return invalidRequest(`Unknown condition: ${key}`);
    }
    if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !SNOWFLAKE.test(v))) {
      return invalidRequest(`${key} must be a list of Discord IDs (17-20 digits)`);
    }
  }
  return null;
}

/**
 * Validates rule request body fields shared between create and update.
 * Returns what is wrong, or null if valid.
 */
function validateRuleBody(
  body: RuleRequestBody,
  options: { requireName: boolean; requireActions: boolean },
): Problem | null {
  if (options.requireName) {
    if (!body.name || typeof body.name !== "string") {
      return problem("errors:validation.ruleName", "Name is required (max 50 chars)");
    }
    if (!isSafeRuleName(body.name)) {
      return problem("errors:validation.ruleName", "Name must be 1-50 characters and cannot contain markdown, mention syntax, or invisible characters");
    }
  } else if (body.name !== undefined) {
    if (typeof body.name !== "string" || !isSafeRuleName(body.name)) {
      return problem("errors:validation.ruleName", "Name must be 1-50 characters and cannot contain markdown, mention syntax, or invisible characters");
    }
  }

  const conditionsError = validateConditions(body.conditions);
  if (conditionsError) return conditionsError;

  if (options.requireActions) {
    if (!body.eventType || !validEventTypes.has(body.eventType)) {
      return problem("rules:validation.noEventType", "Invalid event type");
    }
    if (!Array.isArray(body.actions) || body.actions.length === 0) {
      return problem("rules:form.atLeastOneAction", "At least one action is required");
    }
  } else {
    if (body.eventType && !validEventTypes.has(body.eventType)) {
      return problem("rules:validation.noEventType", "Invalid event type");
    }
  }

  if (body.actions) {
    if (body.actions.length > MAX_ACTIONS_PER_RULE) {
      return problem("errors:limits.reached", `Max ${MAX_ACTIONS_PER_RULE} actions per rule`, { max: MAX_ACTIONS_PER_RULE });
    }
    for (const action of body.actions) {
      const actionError = validateActionConfig(action);
      if (actionError) return actionError;
    }
  }

  if (body.steps?.length) {
    if (body.steps.length > 10) {
      return problem("errors:limits.reached", "Max 10 steps per rule", { max: 10 });
    }
    const conditionCount = body.steps.filter((s) => s.type === "condition").length;
    if (conditionCount > 3) {
      return problem("errors:limits.reached", "Max 3 condition steps per rule", { max: 3 });
    }
    // The bot runs the step graph in preference to the flat action list
    // (executor.ts), so validating only `actions` would leave the path that
    // actually executes unchecked.
    for (const step of body.steps) {
      if (step.type !== "action") continue;
      const action = step.action as { type: string; [key: string]: unknown } | undefined;
      if (!action || typeof action.type !== "string") {
        return problem("rules:ruleList.misconfiguredHint", `Step ${step.id} is missing an action`);
      }
      const actionError = validateActionConfig(action);
      if (actionError) return actionError;
    }
  }

  return null;
}

const ruleRequestBodySchema = {
  type: "object",
  properties: {
    name: { type: "string", maxLength: 50 },
    eventType: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string" },
          webhook: {
            type: "object",
            properties: { url: { type: "string" } },
          },
        },
        additionalProperties: true,
      },
    },
    steps: {
      type: "array",
      maxItems: 10,
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          type: { type: "string" },
        },
        additionalProperties: true,
      },
    },
    entryStepId: { type: "string" },
    conditions: { type: "object", additionalProperties: true },
    priority: { type: "integer" },
    enabled: { type: "boolean" },
  },
  additionalProperties: true,
} as const;

export function registerActionRoutes(app: FastifyInstance): void {
  // --- Constants (for frontend dropdowns) ---
  app.get(
    "/api/actions/constants",
    {
      preHandler: [requireAuth],
      schema: withDocs(undefined, {
        tag: "Actions",
        response: {
          200: {
            type: "object",
            properties: {
              eventTypes: { type: "object", additionalProperties: true },
              actionTypes: { type: "object", additionalProperties: true },
              maxActionsPerRule: { type: "integer" },
              actionTypeFields: { type: "object", additionalProperties: true },
              eventTypeVariables: { type: "object", additionalProperties: true },
              templateVariables: { type: "object", additionalProperties: true },
              eventConditionSupport: { type: "object", additionalProperties: true },
            },
          },
        },
      }),
    },
    async (_request, reply) => {
      reply.send({
        eventTypes: EVENT_TYPES,
        actionTypes: ACTION_TYPES,
        maxActionsPerRule: MAX_ACTIONS_PER_RULE,
        actionTypeFields: ACTION_TYPE_FIELDS,
        eventTypeVariables: EVENT_TYPE_VARIABLES,
        templateVariables: TEMPLATE_VARIABLES,
        // Trigger filters fail closed, so the editor only offers the filters a
        // given trigger can actually satisfy.
        eventConditionSupport: EVENT_CONDITION_SUPPORT,
      });
    },
  );

  // --- Rules CRUD ---
  app.get(
    "/api/guilds/:guildId/actions/rules",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.rules.view")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, {
        tag: "Actions",
        response: { 200: { type: "array", items: { type: "object", additionalProperties: true } } },
      }),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const [rules, lastFiredMap] = await Promise.all([
        getRulesByGuild(guildId),
        getLastFiredByGuild(guildId),
      ]);
      const enriched = rules.map((rule) => ({
        ...rule,
        lastFired: lastFiredMap.get(rule.id)?.toISOString() ?? null,
      }));
      reply.send(enriched);
    },
  );

  app.post(
    "/api/guilds/:guildId/actions/rules",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.rules.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: ruleRequestBodySchema,
        },
        {
          tag: "Actions",
          response: { 201: { type: "object", additionalProperties: true } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as RuleRequestBody;

      const error = validateRuleBody(body, { requireName: true, requireActions: true });
      if (error) {
        reply.code(400).send(error);
        return;
      }

      const settings = await fetchGuildSettings(guildId);
      const count = await countRules(guildId);
      if (count >= settings.maxRules) {
        reply.code(400).send(problem("errors:limits.reached", `Rule limit reached (${settings.maxRules})`, { max: settings.maxRules }));
        return;
      }

      let rule;
      try {
        rule = await createRule({
        guildId,
        name: body.name!,
        eventType: body.eventType as ActionEventType,
        actions: body.actions!.map((a) => ({
          ...a,
          type: a.type as ActionType,
        })),
        ...(body.steps && body.entryStepId
          ? { steps: body.steps as unknown as RuleStep[], entryStepId: body.entryStepId }
          : {}),
        conditions: body.conditions ?? {},
        priority: body.priority ?? 0,
        enabled: body.enabled ?? true,
        createdBy: request.session!.userId,
        });
      } catch (err) {
        // Prisma's unique-constraint violation surfaced unhandled as a 500
        // with a generic client message that told the user nothing they could
        // act on.
        if (typeof err === "object" && err !== null && "code" in err && err.code === "P2002") {
          reply.code(409).send(problem("errors:resources.nameTaken", "A rule with that name already exists"));
          return;
        }
        throw err;
      }

      await notifyCacheInvalidation(guildId);
      reply.code(201).send(rule);
    },
  );

  app.put(
    "/api/guilds/:guildId/actions/rules/:ruleId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.rules.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: ruleRequestBodySchema,
        },
        {
          tag: "Actions",
          response: { 200: { type: "object", additionalProperties: true } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, ruleId } = request.params as {
        guildId: string;
        ruleId: string;
      };
      const body = request.body as RuleRequestBody;

      const error = validateRuleBody(body, { requireName: false, requireActions: false });
      if (error) {
        reply.code(400).send(error);
        return;
      }

      try {
        const updated = await updateRule(Number(ruleId), guildId, {
          ...(body.name !== undefined && { name: body.name }),
          ...(body.eventType !== undefined && {
            eventType: body.eventType as ActionEventType,
          }),
          ...(body.actions !== undefined && {
            actions: body.actions.map((a) => ({
              ...a,
              type: a.type as ActionType,
            })),
          }),
          ...(body.steps && body.entryStepId
            ? { steps: body.steps as unknown as RuleStep[], entryStepId: body.entryStepId }
            : {}),
          ...(body.conditions !== undefined && { conditions: body.conditions }),
          ...(body.priority !== undefined && { priority: body.priority }),
          ...(body.enabled !== undefined && { enabled: body.enabled }),
        });
        await notifyCacheInvalidation(guildId);
        reply.send(updated);
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code === "P2025") {
          reply.code(404).send(gone("Rule not found"));
          return;
        }
        logger.error(
          `Failed to update action rule ${ruleId} in guild ${guildId}`,
          err instanceof Error ? err : new Error(String(err)),
        );
        reply.code(500).send(problem("errors:server.internal", "Failed to update rule"));
      }
    },
  );

  app.delete(
    "/api/guilds/:guildId/actions/rules/:ruleId",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.rules.manage")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, {
        tag: "Actions",
        response: { 200: { type: "object", properties: { success: { type: "boolean" } } } },
      }),
    },
    async (request, reply) => {
      const { guildId, ruleId } = request.params as {
        guildId: string;
        ruleId: string;
      };
      const deleted = await deleteRule(Number(ruleId), guildId);
      if (deleted) {
        await notifyCacheInvalidation(guildId);
      }
      reply.send({ success: deleted });
    },
  );

  // --- Bulk Operations ---
  app.patch(
    "/api/guilds/:guildId/actions/rules/bulk",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.rules.execute")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            required: ["ruleIds", "action"],
            properties: {
              ruleIds: {
                type: "array",
                maxItems: 50,
                items: { type: "integer" },
              },
              action: { type: "string", enum: ["enable", "disable", "delete"] },
            },
          },
        },
        {
          tag: "Actions",
          response: {
            200: {
              type: "object",
              properties: {
                success: { type: "boolean" },
                count: { type: "integer" },
              },
            },
          },
        },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as {
        ruleIds?: number[];
        action?: "enable" | "disable" | "delete";
      };

      if (
        !Array.isArray(body.ruleIds) ||
        body.ruleIds.length === 0 ||
        !body.action
      ) {
        reply.code(400).send(invalidRequest("ruleIds and action are required"));
        return;
      }

      if (body.ruleIds.length > MAX_BULK_RULE_IDS) {
        reply.code(400).send(problem("errors:limits.reached", `Max ${MAX_BULK_RULE_IDS} rules per bulk operation`, { max: MAX_BULK_RULE_IDS }));
        return;
      }

      if (!["enable", "disable", "delete"].includes(body.action)) {
        reply.code(400).send(invalidRequest("Invalid action"));
        return;
      }

      let count: number;
      if (body.action === "delete") {
        count = await bulkDeleteRules(guildId, body.ruleIds);
      } else {
        count = await bulkUpdateRules(guildId, body.ruleIds, {
          enabled: body.action === "enable",
        });
      }

      await notifyCacheInvalidation(guildId);
      reply.send({ success: true, count });
    },
  );

  // --- Per-Rule Analytics ---
  app.get(
    "/api/guilds/:guildId/actions/rules/:ruleId/analytics",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.analytics.view")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          querystring: {
            type: "object",
            properties: { days: { type: "string" } },
          },
        },
        {
          tag: "Actions",
          response: { 200: { type: "object", additionalProperties: true } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId, ruleId } = request.params as {
        guildId: string;
        ruleId: string;
      };
      const query = request.query as { days?: string };
      const days = Math.min(Math.max(Number(query.days) || 7, 1), 30);
      const analytics = await getRuleAnalytics(guildId, Number(ruleId), days);
      reply.send(analytics);
    },
  );

  // --- Settings ---
  app.get(
    "/api/guilds/:guildId/actions/settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.settings.manage")],
      schema: withDocs({ params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] } }, {
        tag: "Actions",
        response: {
          200: {
            type: "object",
            properties: {
              maxRules: { type: "integer" },
              globalEnabled: { type: "boolean" },
              logChannelId: { type: ["string", "null"] },
            },
          },
        },
      }),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      reply.send(await fetchGuildSettings(guildId));
    },
  );

  app.put(
    "/api/guilds/:guildId/actions/settings",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.settings.manage")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          body: {
            type: "object",
            properties: {
              maxRules: { type: "integer" },
              globalEnabled: { type: "boolean" },
              logChannelId: { type: ["string", "null"] },
            },
          },
        },
        {
          tag: "Actions",
          response: { 200: { type: "object", properties: { success: { type: "boolean" } } } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const body = request.body as {
        maxRules?: number;
        globalEnabled?: boolean;
        logChannelId?: string | null;
      };

      const current = await fetchGuildSettings(guildId);

      const maxRules = body.maxRules ?? current.maxRules;
      if (typeof maxRules !== "number" || maxRules < 1 || maxRules > 100) {
        reply.code(400).send(invalidRequest("maxRules must be 1-100"));
        return;
      }

      if (body.logChannelId) {
        if (!(await channelExistsInGuild(guildId, body.logChannelId))) {
          reply.code(400).send(problem("errors:validation.channel", "Invalid log channel"));
          return;
        }
      }

      await setGuildSettings(guildId, {
        maxRules,
        globalEnabled: body.globalEnabled ?? current.globalEnabled,
        logChannelId:
          body.logChannelId !== undefined
            ? body.logChannelId
            : current.logChannelId,
      });

      await notifyCacheInvalidation(guildId, "reloadSettings");
      reply.send({ success: true });
    },
  );

  // --- Analytics ---
  app.get(
    "/api/guilds/:guildId/actions/analytics",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.analytics.view")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          querystring: {
            type: "object",
            properties: { days: { type: "string" } },
          },
        },
        {
          tag: "Actions",
          response: { 200: { type: "object", additionalProperties: true } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { days?: string };
      const days = Math.min(Math.max(Number(query.days) || 7, 1), 30);
      const analytics = await getAnalytics(guildId, days);
      reply.send(analytics);
    },
  );

  // --- Logs ---
  app.get(
    "/api/guilds/:guildId/actions/logs",
    {
      preHandler: [requireAuth, requireGuildAccess, requirePermission("actions.analytics.view")],
      schema: withDocs(
        {
          params: { type: "object", properties: { guildId: { type: "string" } }, required: ["guildId"] },
          querystring: {
            type: "object",
            properties: {
              ruleName: { type: "string", maxLength: 100 },
              since: { type: "string", format: "date-time" },
              page: { type: "integer", minimum: 1, default: 1 },
              limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
            },
          },
        },
        {
          tag: "Actions",
          response: { 200: { type: "object", additionalProperties: true } },
        },
      ),
    },
    async (request, reply) => {
      const { guildId } = request.params as { guildId: string };
      const query = request.query as { ruleName?: string; since?: string; page?: number; limit?: number };
      const result = await getLogPage(guildId, {
        rule: query.ruleName?.trim() || undefined,
        since: query.since ? new Date(query.since) : undefined,
        page: query.page,
        limit: query.limit,
      });
      reply.send(result);
    },
  );
}
