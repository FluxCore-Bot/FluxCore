import { beforeEach, describe, expect, it, vi } from "vitest";
import { Collection } from "discord.js";

const mocks = vi.hoisted(() => ({ config: vi.fn(), entry: vi.fn(), send: vi.fn() }));
vi.mock("@fluxcore/systems/logging/config", () => ({ getLogConfig: mocks.config, isIgnored: () => false }));
vi.mock("@fluxcore/systems/logging/persistence", () => ({ createLogEntry: mocks.entry }));
vi.mock("@fluxcore/systems/logging/sender", () => ({ sendLogEmbed: mocks.send }));
vi.mock("@fluxcore/systems/welcome/config", () => ({ getWelcomeConfig: vi.fn().mockResolvedValue(null) }));
vi.mock("@fluxcore/systems/welcome/send", () => ({ deliverWelcomeMessage: vi.fn() }));

import emojiCreate from "../../src/events/emojiCreate.js";
import emojiDelete from "../../src/events/emojiDelete.js";
import emojiUpdate from "../../src/events/emojiUpdate.js";
import guildMemberRemove from "../../src/events/guildMemberRemove.js";
import messageUpdate from "../../src/events/messageUpdate.js";

const saved = () => mocks.entry.mock.calls.map(([entry]) => entry.eventType);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.config.mockResolvedValue({ enabled: true, channelId: "log" });
});

describe("a member leaving", () => {
  const member = (entries: unknown[], fails = false) =>
    ({
    id: "u1",
    user: { bot: false, tag: "ada", createdTimestamp: 0, displayAvatarURL: () => "https://cdn.test/a.png" },
    joinedTimestamp: 0,
    roles: { cache: new Collection() },
    guild: {
      id: "g1",
      memberCount: 10,
      fetchAuditLogs: fails
        ? vi.fn().mockRejectedValue(new Error("Missing Permissions"))
        : vi.fn().mockResolvedValue({ entries: new Collection(entries.map((e, i) => [String(i), e])) }),
    },
    }) as never;
  const kick = { targetId: "u1", executorId: "staff", reason: "Spam", createdTimestamp: Date.now() };

  it("is recorded as a kick, with who did it, when the audit log says so", async () => {
    await guildMemberRemove.execute(member([kick]));
    expect(mocks.entry).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "memberKick", executorId: "staff" }),
    );
  });

  it.each([
    ["someone else was kicked", [{ ...kick, targetId: "u2" }], false],
    ["they were kicked long ago", [{ ...kick, createdTimestamp: Date.now() - 60_000 }], false],
    ["the audit log cannot be read", [], true],
  ])("is an ordinary departure when %s", async (_why, entries, fails) => {
    await guildMemberRemove.execute(member(entries, fails));
    expect(saved()).toEqual(["memberLeave"]);
  });
});

describe("pinning a message", () => {
  const message = (pinned: boolean, partial = false) =>
    ({
    guild: { id: "g1" },
    channelId: "c1",
    url: "https://discord.test/m",
    content: "Rules",
    pinned,
    partial,
    author: { id: "u1", bot: true },
    }) as never;

  it("is recorded, also for a bot's message", async () => {
    await messageUpdate.execute(message(false), message(true));
    await messageUpdate.execute(message(true), message(false));
    expect(saved()).toEqual(["messagePin", "messageUnpin"]);
  });

  it("is not guessed at when the earlier state is unknown", async () => {
    await messageUpdate.execute(message(false, true), message(true));
    expect(saved()).toEqual([]);
  });
});

describe("emoji", () => {
  const emoji = (name: string) => ({ id: "e1", name, guild: { id: "g1" } }) as never;

  it("records additions, removals and new names, but not other edits", async () => {
    await emojiCreate.execute(emoji("wave"));
    await emojiDelete.execute(emoji("wave"));
    await emojiUpdate.execute(emoji("wave"), emoji("hi"));
    await emojiUpdate.execute(emoji("hi"), emoji("hi"));
    expect(mocks.entry.mock.calls.map(([e]) => e.content.change)).toEqual(["added", "removed", "renamed"]);
  });

  it("does nothing while server logging is off", async () => {
    mocks.config.mockResolvedValue(null);
    await emojiCreate.execute(emoji("wave"));
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
