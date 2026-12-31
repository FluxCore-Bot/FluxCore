import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@fluxcore/config", () => ({
  config: { token: "t", clientId: "c", dashboardSessionSecret: "s", logLevel: "info" },
}));
const mocks = vi.hoisted(() => ({ getSession: vi.fn(), can: vi.fn(), counts: vi.fn() }));
vi.mock("../../../../src/server/shared/session.js", () => ({
  getSession: mocks.getSession,
  touchSession: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../../../src/server/shared/discordApi.js", () => ({ isBotInGuild: vi.fn().mockResolvedValue(true) }));
vi.mock("../../../../src/server/shared/permissions.js", () => ({
  resolveUserPermissions: vi.fn().mockResolvedValue({ permissions: new Set(), isOwner: false, isGuildAdmin: true }),
  hasPermission: (_resolved: unknown, key: string) => mocks.can(key),
}));
vi.mock("@fluxcore/systems/overview", () => ({ getOverviewCounts: mocks.counts }));

import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import { registerOverviewRoutes } from "../../../../src/server/features/overview/routes.js";

async function ask(signedIn = true) {
  const app = Fastify();
  app.decorateRequest("t", (key: string) => key);
  await app.register(fastifyCookie, { secret: "test-secret" });
  registerOverviewRoutes(app);
  await app.ready();
  return app.inject({
    url: "/api/guilds/g1/overview",
    cookies: signedIn ? { session: app.signCookie("valid") } : {},
  });
}

beforeEach(() => {
  mocks.getSession.mockResolvedValue({ userId: "staff", username: "dana", guilds: [] });
  mocks.counts.mockResolvedValue({ openTickets: 7 });
});

it("counts only what the user may open", async () => {
  mocks.can.mockImplementation((key: string) => key === "tickets.list.view");
  expect((await ask()).json()).toEqual({ openTickets: 7 });
  expect(mocks.counts).toHaveBeenCalledWith("g1", {
    tickets: true,
    suggestions: false,
    cases: false,
    warnings: false,
    security: false,
    rules: false,
  });
});

it("needs a session", async () => {
  expect((await ask(false)).statusCode).toBe(401);
});
