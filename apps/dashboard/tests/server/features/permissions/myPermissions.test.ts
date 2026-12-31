import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: { token: "t", clientId: "c", dashboardSessionSecret: "s", logLevel: "info" },
}));
const mockGetSession = vi.fn();
vi.mock("../../../../src/server/shared/session.js", () => ({
  getSession: (...args: unknown[]) => mockGetSession(...args),
  touchSession: vi.fn().mockResolvedValue(undefined),
}));
const mockIsBotInGuild = vi.fn();
vi.mock("../../../../src/server/shared/discordApi.js", () => ({
  isBotInGuild: (...args: unknown[]) => mockIsBotInGuild(...args),
  getGuildOwnerId: vi.fn().mockResolvedValue("owner-1"),
}));
vi.mock("../../../../src/server/shared/permissions.js", () => ({
  resolveUserPermissions: vi.fn().mockResolvedValue({
    permissions: new Set(["dashboard.roles.view"]),
    isOwner: false,
    isGuildAdmin: true,
  }),
  hasPermission: vi.fn().mockReturnValue(true),
  invalidatePermissionCache: vi.fn(),
  createDashboardAuditLog: vi.fn().mockResolvedValue(undefined),
}));
const mockSettings = vi.fn();
vi.mock("@fluxcore/database", () => ({
  getPrisma: () => ({
    dashboardRoleAssignment: { findMany: vi.fn().mockResolvedValue([]) },
    dashboardGuildSettings: { findUnique: mockSettings },
  }),
}));
vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import { registerDashboardPermissionRoutes } from "../../../../src/server/features/permissions/routes.js";

async function ask(signedIn = true) {
  const app = Fastify();
  app.decorateRequest("t", (key: string) => key);
  await app.register(fastifyCookie, { secret: "test-secret" });
  registerDashboardPermissionRoutes(app);
  await app.ready();
  return app.inject({
    url: "/api/guilds/guild-1/my-permissions",
    cookies: signedIn ? { session: app.signCookie("valid") } : {},
  });
}

describe("GET /api/guilds/:guildId/my-permissions", () => {
  beforeEach(() => {
    mockGetSession.mockResolvedValue({ userId: "staff-1", username: "staff", guilds: [] });
    mockIsBotInGuild.mockResolvedValue(true);
    mockSettings.mockResolvedValue({ requirePermissions: true });
  });

  it("tells staff whether role permissions are enforced", async () => {
    expect((await ask()).json()).toMatchObject({ isOwner: false, requirePermissions: true });
    mockSettings.mockResolvedValue(null);
    expect((await ask()).json()).toMatchObject({ requirePermissions: false });
  });

  it("requires a session", async () => {
    expect((await ask(false)).statusCode).toBe(401);
  });

  it("says when the bot is not in the server, so the page can offer to add it", async () => {
    mockIsBotInGuild.mockResolvedValue(false);
    const res = await ask();
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ errorKey: "errors:permissions.botNotInGuild" });
  });
});
