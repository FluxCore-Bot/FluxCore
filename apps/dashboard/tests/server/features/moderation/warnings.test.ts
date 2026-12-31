import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: { token: "t", clientId: "c", dashboardSessionSecret: "s", logLevel: "info" },
}));
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  hasPermission: vi.fn(),
  audit: vi.fn(),
  getWarnings: vi.fn(),
  getWarningById: vi.fn(),
  countGuildWarnings: vi.fn(),
  deleteWarning: vi.fn(),
  deleteAllWarnings: vi.fn(),
  history: vi.fn(),
}));
vi.mock("../../../../src/server/shared/session.js", () => ({
  getSession: mocks.getSession,
  touchSession: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../../../src/server/shared/discordApi.js", () => ({
  isBotInGuild: vi.fn().mockResolvedValue(true),
}));
vi.mock("../../../../src/server/shared/permissions.js", () => ({
  resolveUserPermissions: vi
    .fn()
    .mockResolvedValue({ permissions: new Set(), isOwner: false, isGuildAdmin: true }),
  hasPermission: (_resolved: unknown, key: string) => mocks.hasPermission(key),
  createDashboardAuditLog: mocks.audit,
}));
vi.mock("@fluxcore/systems/warnings/persistence", () => ({
  createWarning: vi.fn(),
  getWarnings: mocks.getWarnings,
  getWarningById: mocks.getWarningById,
  countGuildWarnings: mocks.countGuildWarnings,
  deleteWarning: mocks.deleteWarning,
  deleteAllWarnings: mocks.deleteAllWarnings,
}));
vi.mock("@fluxcore/systems/moderation/history", () => ({ getMemberHistory: mocks.history }));
vi.mock("@fluxcore/systems/bridge/client", () => ({ askBot: vi.fn() }));
vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import { registerHistoryRoutes } from "../../../../src/server/features/moderation/history-routes.js";
import { registerWarningRoutes } from "../../../../src/server/features/moderation/warnings-routes.js";

const ADA = "284719203847561200";

async function ask(method: "GET" | "DELETE", path: string, signedIn = true) {
  const app = Fastify();
  app.decorateRequest("t", (key: string) => key);
  await app.register(fastifyCookie, { secret: "test-secret" });
  registerWarningRoutes(app);
  registerHistoryRoutes(app);
  await app.ready();
  return app.inject({
    method,
    url: `/api/guilds/g1${path}`,
    cookies: signedIn ? { session: app.signCookie("valid") } : {},
  });
}

const warning = { id: 7, userId: ADA, moderatorId: "m1", reason: "Spam", createdAt: "2026-12-30T10:00:00.000Z" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ userId: "staff", username: "dana", guilds: [] });
  mocks.hasPermission.mockReturnValue(true);
});

describe("warnings", () => {
  it("reports the server's total next to the filtered one", async () => {
    mocks.getWarnings.mockResolvedValue({ warnings: [], total: 12 });
    mocks.countGuildWarnings.mockResolvedValue(34);
    expect((await ask("GET", `/warnings?userId=${ADA}`)).json()).toMatchObject({ total: 12, serverTotal: 34 });
    expect((await ask("GET", "/warnings")).json()).toMatchObject({ total: 12, serverTotal: 12 });
  });

  it("keeps a record of a deleted warning", async () => {
    mocks.getWarningById.mockResolvedValue(warning);
    expect((await ask("DELETE", "/warnings/7")).statusCode).toBe(200);
    expect(mocks.deleteWarning).toHaveBeenCalledWith(7, "g1");
    expect(mocks.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "staff",
        action: "moderation.warning.delete",
        targetId: "#7",
        details: expect.objectContaining({ targetId: ADA, reason: "Spam" }),
      }),
    );
  });

  it("keeps every warning's details when all are deleted", async () => {
    mocks.deleteAllWarnings.mockResolvedValue([warning, { ...warning, id: 8 }]);
    expect((await ask("DELETE", `/warnings/user/${ADA}`)).json()).toEqual({ success: true, count: 2 });
    const [entry] = mocks.audit.mock.calls[0];
    expect(entry).toMatchObject({ action: "moderation.warning.delete_all", targetId: ADA });
    expect(entry.details.warnings.map((w: { id: number }) => w.id)).toEqual([7, 8]);
  });

  it("records nothing when there was nothing to delete", async () => {
    mocks.getWarningById.mockResolvedValue(null);
    mocks.deleteAllWarnings.mockResolvedValue([]);
    expect((await ask("DELETE", "/warnings/7")).statusCode).toBe(404);
    await ask("DELETE", `/warnings/user/${ADA}`);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("member history", () => {
  const url = `/members/${ADA}/history`;

  it("asks only for the kinds of record the user may see", async () => {
    mocks.hasPermission.mockImplementation((key: string) => key === "moderation.warnings.view");
    mocks.history.mockResolvedValue({ entries: [], totals: {} });
    expect((await ask("GET", url)).statusCode).toBe(200);
    expect(mocks.history).toHaveBeenCalledWith("g1", ADA, {
      cases: false,
      warnings: true,
      logs: false,
      security: false,
    });
  });

  it("refuses people who may see none of it, strangers and nonsense ids", async () => {
    mocks.hasPermission.mockReturnValue(false);
    expect((await ask("GET", url)).statusCode).toBe(403);
    expect((await ask("GET", url, false)).statusCode).toBe(401);
    expect((await ask("GET", "/members/ada/history")).statusCode).toBe(400);
    expect(mocks.history).not.toHaveBeenCalled();
  });
});
