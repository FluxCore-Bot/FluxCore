import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  createModCase: vi.fn(),
  postToModLog: vi.fn(),
}));
vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@fluxcore/database", () => ({
  getPrisma: () => ({ warnPunishment: { findFirst: mocks.findFirst } }),
}));
vi.mock("../../../src/moderation/persistence.js", () => ({ createModCase: mocks.createModCase }));
vi.mock("../../../src/moderation/modLog.js", () => ({ postToModLog: mocks.postToModLog }));

import { checkAndExecutePunishment } from "../../../src/warnings/escalation.js";

const member = {
  id: "u1",
  timeout: vi.fn(),
  kick: vi.fn(),
  ban: vi.fn(),
  guild: { id: "g1", channels: { cache: { get: () => undefined } } },
  client: { user: { id: "bot" } },
};
const run = (count = 3) => checkAndExecutePunishment("g1", "u1", count, member);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.createModCase.mockResolvedValue({ id: 900, number: 9, expiresAt: null });
});

describe("checkAndExecutePunishment", () => {
  it.each(["kick", "ban"] as const)("records a %s as a case by the bot", async (action) => {
    mocks.findFirst.mockResolvedValue({ threshold: 3, action, duration: null });
    expect(await run()).toEqual({ triggered: true, action, threshold: 3 });
    expect(member[action]).toHaveBeenCalledTimes(1);
    expect(mocks.createModCase).toHaveBeenCalledWith(
      expect.objectContaining({ guildId: "g1", targetId: "u1", moderatorId: "bot", action }),
    );
    expect(mocks.postToModLog).toHaveBeenCalledWith(
      member.guild,
      expect.objectContaining({ action, reference: "Case #9" }),
    );
  });

  it("records a timeout with its default duration and expiry", async () => {
    mocks.findFirst.mockResolvedValue({ threshold: 3, action: "timeout", duration: null });
    await run();
    expect(member.timeout).toHaveBeenCalledWith(3_600_000, expect.any(String));
    expect(mocks.createModCase).toHaveBeenCalledWith(
      expect.objectContaining({ duration: 3600, expiresAt: expect.any(Date) }),
    );
  });

  it("records nothing when the punishment fails", async () => {
    mocks.findFirst.mockResolvedValue({ threshold: 3, action: "ban", duration: null });
    member.ban.mockRejectedValue(new Error("Missing Permissions"));
    expect(await run()).toEqual({ triggered: false });
    expect(mocks.createModCase).not.toHaveBeenCalled();
  });

  it("still reports the punishment when recording it fails", async () => {
    mocks.findFirst.mockResolvedValue({ threshold: 3, action: "kick", duration: null });
    mocks.createModCase.mockRejectedValue(new Error("db down"));
    expect(await run()).toEqual({ triggered: true, action: "kick", threshold: 3 });
  });

  it("does nothing past a threshold or without one", async () => {
    mocks.findFirst.mockResolvedValue({ threshold: 3, action: "kick", duration: null });
    expect(await run(4)).toEqual({ triggered: false });
    mocks.findFirst.mockResolvedValue(null);
    expect(await run()).toEqual({ triggered: false });
    expect(member.kick).not.toHaveBeenCalled();
  });
});
