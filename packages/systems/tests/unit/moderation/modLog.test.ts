import { describe, it, expect, vi, beforeEach } from "vitest";
import { ChannelType, type EmbedBuilder } from "discord.js";

const mocks = vi.hoisted(() => ({
  getModSettings: vi.fn(),
  getLogConfig: vi.fn(),
  createLogEntry: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: mocks.error },
}));
vi.mock("../../../src/logging/config.js", () => ({ getLogConfig: mocks.getLogConfig }));
vi.mock("../../../src/logging/persistence.js", () => ({ createLogEntry: mocks.createLogEntry }));
vi.mock("../../../src/moderation/persistence.js", () => ({ getModSettings: mocks.getModSettings }));

import { postToModLog, type ModLogEntry } from "../../../src/moderation/modLog.js";

const send = vi.fn<(payload: { embeds: EmbedBuilder[] }) => Promise<unknown>>();
const guild = {
  id: "g1",
  channels: {
    cache: { get: (id: string) => (id === "log" ? { type: ChannelType.GuildText, send } : undefined) },
  },
};
const entry: ModLogEntry = {
  action: "ban",
  targetId: "u1",
  moderatorId: "m1",
  reason: "Raid",
  reference: "Case #12",
};
const posted = () => JSON.stringify(send.mock.calls[0][0].embeds[0].toJSON());

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getLogConfig.mockResolvedValue(null);
  mocks.getModSettings.mockResolvedValue({ guildId: "g1", dmOnPunishment: true, modLogChannelId: "log" });
});

describe("postToModLog", () => {
  it("posts who did what to whom, and why", async () => {
    await postToModLog(guild, entry);
    expect(send).toHaveBeenCalledTimes(1);
    for (const text of ["Member Banned", "<@u1>", "<@m1>", "Raid", "Case #12"]) {
      expect(posted()).toContain(text);
    }
    expect(posted()).not.toContain("Expires");
  });

  it("includes the expiry of a temporary punishment", async () => {
    await postToModLog(guild, { ...entry, action: "tempban", expiresAt: new Date(1_800_000_000_000) });
    expect(posted()).toContain("<t:1800000000:f>");
  });

  it("copes with a missing or oversized reason", async () => {
    await postToModLog(guild, { ...entry, reason: null });
    expect(posted()).toContain("No reason provided");
    send.mockClear();
    await postToModLog(guild, { ...entry, reason: "x".repeat(4000) });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("posts nothing when no channel is set", async () => {
    mocks.getModSettings.mockResolvedValue({ guildId: "g1", dmOnPunishment: true, modLogChannelId: null });
    await postToModLog(guild, entry);
    expect(send).not.toHaveBeenCalled();
  });

  it("records the action in the Moderation event log when that is on", async () => {
    mocks.getLogConfig.mockResolvedValue({ enabled: true, channelId: "log" });
    await postToModLog(guild, entry);
    expect(mocks.createLogEntry).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "modBan", targetId: "u1", executorId: "m1" }),
    );
    // Both features point at the same channel, which should not hear it twice.
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("posts nothing and records nothing when neither is set up", async () => {
    mocks.getModSettings.mockResolvedValue({ guildId: "g1", dmOnPunishment: true, modLogChannelId: null });
    await postToModLog(guild, entry);
    expect(send).not.toHaveBeenCalled();
    expect(mocks.createLogEntry).not.toHaveBeenCalled();
  });

  it("never fails the command, since the punishment has already happened", async () => {
    send.mockRejectedValue(new Error("Missing Permissions"));
    await expect(postToModLog(guild, entry)).resolves.toBeUndefined();
    mocks.getModSettings.mockRejectedValue(new Error("db down"));
    await expect(postToModLog(guild, entry)).resolves.toBeUndefined();
    expect(mocks.error).toHaveBeenCalledTimes(1);
  });
});
