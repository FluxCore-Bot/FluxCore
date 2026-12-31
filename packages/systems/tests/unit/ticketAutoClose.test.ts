import { beforeEach, expect, it, vi } from "vitest";
import { SnowflakeUtil } from "discord.js";

const mocks = vi.hoisted(() => ({ settings: vi.fn(), inactive: vi.fn(), close: vi.fn() }));
vi.mock("@fluxcore/utils", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("@fluxcore/database", () => ({
  getPrisma: () => ({ ticketGuildSettings: { findMany: mocks.settings } }),
}));
vi.mock("../../src/tickets/persistence.js", () => ({ getInactiveTickets: mocks.inactive }));
vi.mock("../../src/tickets/close.js", () => ({ closeTicketInDiscord: mocks.close }));

import { closeInactiveTickets } from "../../src/tickets/autoClose.js";

const NOW = Date.UTC(2026, 11, 31, 12);
const HOUR = 3_600_000;
const channelWithLastMessage = (hoursAgo: number) => ({
  isTextBased: () => true,
  lastMessageId: SnowflakeUtil.generate({ timestamp: NOW - hoursAgo * HOUR }).toString(),
});
const guild = {
  id: "g1",
  channels: { cache: new Map([["busy", channelWithLastMessage(1)], ["quiet", channelWithLastMessage(30)]]) },
};
const client = { guilds: { cache: new Map([["g1", guild]]) } };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.settings.mockResolvedValue([{ guildId: "g1", autoCloseHours: 24 }]);
});

it("closes only tickets nobody has written in for that long", async () => {
  mocks.inactive.mockResolvedValue([
    { id: 1, channelId: "busy" },
    { id: 2, channelId: "quiet" },
    { id: 3, channelId: "deleted" },
  ]);
  await closeInactiveTickets(client as never, NOW);
  expect(mocks.inactive).toHaveBeenCalledWith("g1", new Date(NOW - 24 * HOUR));
  expect(mocks.close.mock.calls.map(([, ticket]) => ticket.id)).toEqual([2, 3]);
});

it("carries on after one ticket fails", async () => {
  mocks.inactive.mockResolvedValue([{ id: 2, channelId: "quiet" }, { id: 3, channelId: "deleted" }]);
  mocks.close.mockRejectedValueOnce(new Error("db down"));
  await closeInactiveTickets(client as never, NOW);
  expect(mocks.close).toHaveBeenCalledTimes(2);
});

it("only asks for servers that turned it on, and skips ones the bot left", async () => {
  mocks.settings.mockResolvedValue([{ guildId: "left", autoCloseHours: 24 }]);
  await closeInactiveTickets(client as never, NOW);
  expect(mocks.settings.mock.calls[0][0].where).toEqual({ autoCloseHours: { gt: 0 } });
  expect(mocks.inactive).not.toHaveBeenCalled();
});
