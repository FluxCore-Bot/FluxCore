import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: {
    token: "test-token",
    clientId: "test-client-id",
    dashboardSessionSecret: "session-secret",
    logLevel: "info",
  },
}));

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  resolveUserPermissions: vi.fn(),
  hasPermission: vi.fn(),
  audit: vi.fn(),
  getModCases: vi.fn(),
  getModCaseById: vi.fn(),
  getModCaseStats: vi.fn(),
  updateModCase: vi.fn(),
  deleteModCase: vi.fn(),
  getModSettings: vi.fn(),
  upsertModSettings: vi.fn(),
}));

vi.mock("../../../../src/server/shared/session.js", () => ({
  getSession: mocks.getSession,
  touchSession: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../../../src/server/shared/discordApi.js", () => ({
  isBotInGuild: vi.fn().mockResolvedValue(true),
  getGuildOwnerId: vi.fn().mockResolvedValue("owner-1"),
}));
vi.mock("../../../../src/server/shared/permissions.js", () => ({
  resolveUserPermissions: mocks.resolveUserPermissions,
  hasPermission: mocks.hasPermission,
  invalidatePermissionCache: vi.fn(),
  createDashboardAuditLog: mocks.audit,
}));
vi.mock("@fluxcore/systems/moderation/persistence", () => ({
  getModCases: mocks.getModCases,
  getModCaseById: mocks.getModCaseById,
  getModCaseStats: mocks.getModCaseStats,
  updateModCase: mocks.updateModCase,
  deleteModCase: mocks.deleteModCase,
  getModSettings: mocks.getModSettings,
  upsertModSettings: mocks.upsertModSettings,
}));
vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import { CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import { registerModerationRoutes } from "../../../../src/server/features/moderation/routes.js";

async function buildApp() {
  const app = Fastify();
  await app.register(fastifyCookie, { secret: "test-secret" });
  app.decorateRequest("t", (key: string) => key);
  registerModerationRoutes(app);
  await app.ready();
  return app;
}

const BASE = "/api/guilds/guild-1";

describe("moderation routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let cookies: { session: string };

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      userId: "user-1",
      username: "testuser",
      guilds: [{ id: "guild-1", name: "Test", permissions: "32" }],
    });
    mocks.resolveUserPermissions.mockResolvedValue({
      permissions: new Set(["*"]),
      isOwner: false,
      isGuildAdmin: true,
    });
    mocks.hasPermission.mockReturnValue(true);
    mocks.getModCases.mockResolvedValue({ cases: [], total: 0 });
    mocks.getModCaseStats.mockResolvedValue({ total: 47, activeTempbans: 7, last24h: 5 });
    app = await buildApp();
    cookies = { session: app.signCookie("session-1") };
  });
  afterEach(() => app.close());

  describe("GET /cases", () => {
    it("defaults to the page size the dashboard paginates by", async () => {
      // The schema default is injected before the handler runs. When it
      // disagreed with the client, the last pages of cases came back empty.
      const res = await app.inject({ url: `${BASE}/cases`, cookies });
      expect(res.statusCode).toBe(200);
      expect(mocks.getModCases).toHaveBeenCalledWith(
        "guild-1",
        expect.objectContaining({ page: 1, limit: CASES_PER_PAGE }),
      );
    });

    it("honours an explicit limit", async () => {
      await app.inject({ url: `${BASE}/cases?limit=25&page=2`, cookies });
      expect(mocks.getModCases).toHaveBeenCalledWith(
        "guild-1",
        expect.objectContaining({ page: 2, limit: 25 }),
      );
    });

    it("rejects an unknown action", async () => {
      const res = await app.inject({ url: `${BASE}/cases?action=explode`, cookies });
      expect(res.statusCode).toBe(400);
    });
  });

  describe("GET /cases filters", () => {
    it("passes moderator, dates and order through", async () => {
      const res = await app.inject({
        url: `${BASE}/cases?moderatorId=m1&from=2026-12-26T00:00:00.000Z&to=2026-12-28T00:00:00.000Z&order=asc`,
        cookies,
      });
      expect(res.statusCode).toBe(200);
      expect(mocks.getModCases).toHaveBeenCalledWith(
        "guild-1",
        expect.objectContaining({
          moderatorId: "m1",
          from: new Date("2026-12-26T00:00:00.000Z"),
          to: new Date("2026-12-28T00:00:00.000Z"),
          order: "asc",
        }),
      );
    });

    it.each(["from=yesterday", "to=nope", "order=sideways"])("rejects %s", async (query) => {
      expect((await app.inject({ url: `${BASE}/cases?${query}`, cookies })).statusCode).toBe(400);
      expect(mocks.getModCases).not.toHaveBeenCalled();
    });
  });

  describe("PUT /cases/:caseId", () => {
    const put = (reason: string) =>
      app.inject({ method: "PUT", url: `${BASE}/cases/12`, cookies, payload: { reason } });

    it("records who made the correction", async () => {
      mocks.updateModCase.mockResolvedValue({ id: 12, reason: "Spam" });
      expect((await put("  Spam ")).statusCode).toBe(200);
      expect(mocks.updateModCase).toHaveBeenCalledWith(12, "guild-1", {
        reason: "Spam",
        editorId: "user-1",
      });
    });

    it("rejects a blank or oversized reason", async () => {
      for (const reason of ["", "   ", "x".repeat(501)]) {
        expect((await put(reason)).statusCode).toBe(400);
      }
      expect(mocks.updateModCase).not.toHaveBeenCalled();
    });

    it("returns 404 for a missing case, and 403 without permission", async () => {
      mocks.updateModCase.mockResolvedValue(null);
      expect((await put("Spam")).statusCode).toBe(404);
      mocks.hasPermission.mockReturnValue(false);
      expect((await put("Spam")).statusCode).toBe(403);
    });
  });

  describe("GET /cases/stats", () => {
    it("returns guild-wide totals and is not captured by /cases/:caseId", async () => {
      const res = await app.inject({ url: `${BASE}/cases/stats`, cookies });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ total: 47, activeTempbans: 7, last24h: 5 });
      expect(mocks.getModCaseStats).toHaveBeenCalledWith("guild-1");
      expect(mocks.getModCaseById).not.toHaveBeenCalled();
    });

    it("rejects an unauthenticated request", async () => {
      const res = await app.inject({ url: `${BASE}/cases/stats` });
      expect(res.statusCode).toBe(401);
      expect(mocks.getModCaseStats).not.toHaveBeenCalled();
    });

    it("requires permission to view cases", async () => {
      mocks.hasPermission.mockReturnValue(false);
      const res = await app.inject({ url: `${BASE}/cases/stats`, cookies });
      expect(res.statusCode).toBe(403);
      expect(mocks.getModCaseStats).not.toHaveBeenCalled();
    });
  });

  describe("DELETE /cases/:caseId", () => {
    const del = (id: string) => app.inject({ method: "DELETE", url: `${BASE}/cases/${id}`, cookies });

    it("deletes a case", async () => {
      mocks.getModCaseById.mockResolvedValue({ id: 12, number: 3, action: "ban", reason: "Raid" });
      mocks.deleteModCase.mockResolvedValue("deleted");
      const res = await del("12");
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ success: true });
      expect(mocks.deleteModCase).toHaveBeenCalledWith(12, "guild-1");
      expect(mocks.audit).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user-1",
          action: "moderation.case.delete",
          targetId: "#3",
          details: expect.objectContaining({ reason: "Raid" }),
        }),
      );
    });

    it("refuses to delete an active tempban", async () => {
      mocks.deleteModCase.mockResolvedValue("active_tempban");
      expect((await del("12")).statusCode).toBe(409);
      expect(mocks.audit).not.toHaveBeenCalled();
    });

    it("returns 404 for a missing case", async () => {
      mocks.deleteModCase.mockResolvedValue("not_found");
      expect((await del("12")).statusCode).toBe(404);
    });

    it("rejects an invalid id", async () => {
      expect((await del("abc")).statusCode).toBe(400);
      expect(mocks.deleteModCase).not.toHaveBeenCalled();
    });

    it("requires permission to manage cases", async () => {
      mocks.hasPermission.mockReturnValue(false);
      expect((await del("12")).statusCode).toBe(403);
      expect(mocks.deleteModCase).not.toHaveBeenCalled();
    });
  });
});
