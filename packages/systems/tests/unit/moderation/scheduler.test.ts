/**
 * Unit tests: lifting expired tempbans.
 *
 * The case row is the only thing that gets a member unbanned, so these pin down
 * when it may be closed: after the ban is gone, or after giving up out loud.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getExpiredTempbans: vi.fn(),
  deactivateModCase: vi.fn(),
  recordUnbanFailure: vi.fn(),
  getModSettings: vi.fn(),
  loadLogConfigs: vi.fn(),
  createLogEntry: vi.fn(),
}));

vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../../../src/moderation/persistence.js", () => ({
  getExpiredTempbans: mocks.getExpiredTempbans,
  deactivateModCase: mocks.deactivateModCase,
  recordUnbanFailure: mocks.recordUnbanFailure,
  getModSettings: mocks.getModSettings,
}));
vi.mock("../../../src/logging/config.js", () => ({ loadLogConfigs: mocks.loadLogConfigs }));
vi.mock("../../../src/logging/persistence.js", () => ({ createLogEntry: mocks.createLogEntry }));

import { ChannelType, DiscordAPIError } from "discord.js";
import { checkExpiredTempbans } from "../../../src/moderation/scheduler.js";
import { MAX_UNBAN_ATTEMPTS } from "../../../src/moderation/constants.js";
import type { ModCase } from "../../../src/moderation/types.js";

const NOW = new Date("2026-06-01T12:00:00.000Z");
const MINUTE = 60_000;

function makeCase(overrides: Partial<ModCase> = {}): ModCase {
  return {
    id: 9001,
    number: 7,
    guildId: "g1",
    targetId: "u1",
    moderatorId: "m1",
    action: "tempban",
    reason: null,
    duration: 3600,
    expiresAt: new Date(NOW.getTime() - MINUTE),
    active: true,
    createdAt: new Date(NOW.getTime() - 61 * MINUTE),
    unbanAttempts: 0,
    unbanRetryAt: null,
    unbanFailedAt: null,
    unbanError: null,
    ...overrides,
  };
}

function discordError(code: number, message: string, status: number) {
  return new DiscordAPIError({ code, message }, code, status, "DELETE", "https://discord.test", {
    files: undefined,
    body: undefined,
  });
}

function setup() {
  const unban = vi.fn<(userId: string, reason?: string) => Promise<unknown>>().mockResolvedValue(null);
  const send = vi.fn().mockResolvedValue(undefined);
  const channel = { type: ChannelType.GuildText, send };
  const guild = {
    id: "g1",
    members: { unban },
    channels: {
      cache: new Map([
        ["log-channel", channel],
        ["mod-channel", channel],
      ]),
    },
  };
  const fetch = vi.fn<(guildId: string) => Promise<typeof guild>>().mockResolvedValue(guild);
  return { client: { guilds: { fetch } }, fetch, unban, send };
}

describe("checkExpiredTempbans", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: NOW });
    mocks.getExpiredTempbans.mockResolvedValue([makeCase()]);
    mocks.deactivateModCase.mockResolvedValue(undefined);
    mocks.recordUnbanFailure.mockResolvedValue(true);
    mocks.getModSettings.mockResolvedValue({ guildId: "g1", dmOnPunishment: true, modLogChannelId: null });
    mocks.loadLogConfigs.mockResolvedValue([]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("closes the case once the member is unbanned", async () => {
    const { client, unban } = setup();
    await checkExpiredTempbans(client);
    expect(unban).toHaveBeenCalledWith("u1", "Tempban expired");
    expect(mocks.deactivateModCase).toHaveBeenCalledWith(9001);
    expect(mocks.recordUnbanFailure).not.toHaveBeenCalled();
  });

  it("treats Unknown Ban as already lifted", async () => {
    const { client, unban } = setup();
    unban.mockRejectedValue(discordError(10026, "Unknown Ban", 404));
    await checkExpiredTempbans(client);
    expect(mocks.deactivateModCase).toHaveBeenCalledWith(9001);
    expect(mocks.recordUnbanFailure).not.toHaveBeenCalled();
    expect(mocks.createLogEntry).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing permission", discordError(50013, "Missing Permissions", 403)],
    ["an outage", new Error("Service Unavailable")],
  ])("keeps the case open and schedules a retry after %s", async (_label, error) => {
    const { client, unban } = setup();
    unban.mockRejectedValue(error);
    await checkExpiredTempbans(client);
    expect(mocks.deactivateModCase).not.toHaveBeenCalled();
    expect(mocks.recordUnbanFailure).toHaveBeenCalledWith(expect.objectContaining({ id: 9001 }), {
      error: error.message,
      retryAt: new Date(NOW.getTime() + MINUTE),
    });
    expect(mocks.createLogEntry).not.toHaveBeenCalled();
  });

  it("retries when the guild itself cannot be fetched", async () => {
    const { client, fetch } = setup();
    fetch.mockRejectedValue(new Error("Service Unavailable"));
    await checkExpiredTempbans(client);
    expect(mocks.deactivateModCase).not.toHaveBeenCalled();
    expect(mocks.recordUnbanFailure).toHaveBeenCalledTimes(1);
  });

  it.each([
    [1, 2 * MINUTE],
    [4, 16 * MINUTE],
    [MAX_UNBAN_ATTEMPTS - 2, 6 * 60 * MINUTE],
  ])("backs off after %i earlier failures, up to a cap", async (unbanAttempts, delay) => {
    const { client, unban } = setup();
    mocks.getExpiredTempbans.mockResolvedValue([makeCase({ unbanAttempts })]);
    unban.mockRejectedValue(new Error("down"));
    await checkExpiredTempbans(client);
    expect(mocks.recordUnbanFailure).toHaveBeenCalledWith(expect.anything(), {
      error: "down",
      retryAt: new Date(NOW.getTime() + delay),
    });
  });

  it("checks the remaining cases when one cannot be saved", async () => {
    const { client, unban } = setup();
    mocks.getExpiredTempbans.mockResolvedValue([makeCase(), makeCase({ id: 8, targetId: "u2" })]);
    mocks.deactivateModCase.mockRejectedValueOnce(new Error("database down"));
    await checkExpiredTempbans(client);
    expect(unban).toHaveBeenCalledWith("u2", "Tempban expired");
    expect(mocks.deactivateModCase).toHaveBeenCalledWith(8);
    // The ban was lifted, so a failed write is not a failed unban.
    expect(mocks.recordUnbanFailure).not.toHaveBeenCalled();
  });

  describe("on the last attempt", () => {
    beforeEach(() => {
      mocks.getExpiredTempbans.mockResolvedValue([makeCase({ unbanAttempts: MAX_UNBAN_ATTEMPTS - 1 })]);
    });

    it("gives up and records it in the dashboard's event log", async () => {
      const { client, unban } = setup();
      unban.mockRejectedValue(discordError(50013, "Missing Permissions", 403));
      await checkExpiredTempbans(client);
      expect(mocks.recordUnbanFailure).toHaveBeenCalledWith(expect.objectContaining({ id: 9001 }), {
        error: "Missing Permissions",
        retryAt: null,
      });
      expect(mocks.createLogEntry).toHaveBeenCalledWith({
        guildId: "g1",
        category: "moderation",
        eventType: "modTempbanLiftFailed",
        targetId: "u1",
        content: { caseId: 7, attempts: MAX_UNBAN_ATTEMPTS, error: "Missing Permissions" },
      });
    });

    it.each([
      ["the Moderation Events log channel", "log-channel", null, 1],
      ["the Mod Log Channel", null, "mod-channel", 1],
      ["both channels when they differ", "log-channel", "mod-channel", 2],
      ["one channel once when both settings name it", "mod-channel", "mod-channel", 1],
    ])("tells staff in %s", async (_label, logChannelId, modLogChannelId, messages) => {
      const { client, unban, send } = setup();
      unban.mockRejectedValue(new Error("Missing Permissions"));
      if (logChannelId) {
        mocks.loadLogConfigs.mockResolvedValue([
          { category: "moderation", enabled: true, channelId: logChannelId },
        ]);
      }
      mocks.getModSettings.mockResolvedValue({ guildId: "g1", dmOnPunishment: true, modLogChannelId });
      await checkExpiredTempbans(client);
      expect(send).toHaveBeenCalledTimes(messages);
      const text = JSON.stringify(send.mock.calls[0]);
      expect(text).toContain("<@u1>");
      expect(text).toContain("#7");
      expect(text).toContain("Missing Permissions");
    });

    it("does not post to a log channel that is switched off", async () => {
      const { client, unban, send } = setup();
      unban.mockRejectedValue(new Error("down"));
      mocks.loadLogConfigs.mockResolvedValue([
        { category: "moderation", enabled: false, channelId: "log-channel" },
      ]);
      await checkExpiredTempbans(client);
      expect(send).not.toHaveBeenCalled();
    });

    it("still records the failure when the guild is unreachable", async () => {
      const { client, fetch, send } = setup();
      fetch.mockRejectedValue(new Error("Unknown Guild"));
      await checkExpiredTempbans(client);
      expect(mocks.createLogEntry).toHaveBeenCalledTimes(1);
      expect(send).not.toHaveBeenCalled();
    });

    it("stays quiet when an overlapping check already recorded this attempt", async () => {
      const { client, unban } = setup();
      unban.mockRejectedValue(new Error("down"));
      mocks.recordUnbanFailure.mockResolvedValue(false);
      await checkExpiredTempbans(client);
      expect(mocks.createLogEntry).not.toHaveBeenCalled();
    });
  });
});
