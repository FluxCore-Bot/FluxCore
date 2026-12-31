import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ settings: vi.fn(), send: vi.fn() }));
vi.mock("@fluxcore/systems/actions/config", () => ({ getGuildSettingsOrDefault: mocks.settings }));
vi.mock("@fluxcore/systems/logging/sender", () => ({ sendLogEmbed: mocks.send }));

import { reportRuleFailure } from "../../../../src/features/automation/system/failureReport.js";

const guild = { id: "g1" };
const client = { guilds: { cache: new Map([["g1", guild]]) } } as never;
const rule = (id: number) => ({ id, guildId: "g1", name: "Greet" }) as never;
const MINUTE = 60_000;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.settings.mockReturnValue({ logChannelId: "log" });
});

it("tells staff which rule failed and why, but not over and over", async () => {
  await reportRuleFailure(client, rule(1), "sendMessage", "Missing Access", 0);
  await reportRuleFailure(client, rule(1), "sendMessage", "Missing Access", 5 * MINUTE);
  expect(mocks.send).toHaveBeenCalledTimes(1);
  expect(mocks.send.mock.calls[0].slice(0, 2)).toEqual([guild, "log"]);
  expect(JSON.stringify(mocks.send.mock.calls[0][2].toJSON())).toMatch(/Greet.*Missing Access/);

  await reportRuleFailure(client, rule(1), "addRole", "Missing Access", 5 * MINUTE);
  await reportRuleFailure(client, rule(1), "sendMessage", "Missing Access", 11 * MINUTE);
  expect(mocks.send).toHaveBeenCalledTimes(3);
});

it("stays silent without a log channel", async () => {
  mocks.settings.mockReturnValue({ logChannelId: null });
  await reportRuleFailure(client, rule(2), "sendMessage", "x", 0);
  expect(mocks.send).not.toHaveBeenCalled();
});
