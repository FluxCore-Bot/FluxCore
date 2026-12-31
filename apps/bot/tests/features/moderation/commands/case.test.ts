import { describe, it, expect, vi } from "vitest";
import type { ModCase } from "@fluxcore/systems/moderation/types";

vi.mock("@fluxcore/utils", () => ({ errorEmbed: vi.fn(), checkPermissions: () => mocks.checkPermissions() }));
const mocks = vi.hoisted(() => ({ getModCaseByNumber: vi.fn(), checkPermissions: vi.fn() }));
vi.mock("@fluxcore/systems/moderation/persistence", () => ({
  getModCaseByNumber: mocks.getModCaseByNumber,
}));

import command, { buildCaseEmbed } from "../../../../src/features/moderation/commands/case.js";

const RETRY_AT = new Date("2026-06-01T12:05:00.000Z");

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
    expiresAt: new Date("2026-06-01T12:00:00.000Z"),
    active: true,
    createdAt: new Date("2026-06-01T11:00:00.000Z"),
    unbanAttempts: 0,
    unbanRetryAt: null,
    unbanFailedAt: null,
    unbanError: null,
    ...overrides,
  };
}

function unbanField(modCase: ModCase): string | undefined {
  return buildCaseEmbed(modCase).toJSON().fields?.find((f) => f.name === "Unban")?.value;
}

describe("/case embed", () => {
  it("says nothing about unbanning when no attempt has failed", () => {
    expect(unbanField(makeCase())).toBeUndefined();
  });

  it("shows a pending retry with its last error", () => {
    const value = unbanField(
      makeCase({ unbanAttempts: 2, unbanRetryAt: RETRY_AT, unbanError: "Missing Permissions" }),
    );
    expect(value).toContain("Failed attempts: 2");
    expect(value).toContain(`<t:${RETRY_AT.getTime() / 1000}:R>`);
    expect(value).toContain("Missing Permissions");
  });

  it("says the bot gave up and the member needs unbanning by hand", () => {
    const value = unbanField(
      makeCase({ active: false, unbanAttempts: 12, unbanFailedAt: RETRY_AT, unbanError: "Missing Permissions" }),
    );
    expect(value).toContain("gave up");
    expect(value).toContain("by hand");
    expect(value).toContain("Missing Permissions");
  });

  it("drops the warning once a later attempt lifted the ban", () => {
    expect(unbanField(makeCase({ active: false, unbanAttempts: 2, unbanError: "down" }))).toBeUndefined();
  });
});

describe("/case lookup", () => {
  it("finds a case by the server's own number, and never shows the database id", async () => {
    mocks.checkPermissions.mockResolvedValue(true);
    mocks.getModCaseByNumber.mockResolvedValue(makeCase());
    const reply = vi.fn();
    const interaction = { guildId: "g1", options: { getInteger: () => 7 }, reply };
    await command.execute(interaction as never);
    expect(mocks.getModCaseByNumber).toHaveBeenCalledWith(7, "g1");
    const shown = JSON.stringify(reply.mock.calls[0]);
    expect(shown).toContain("Case #7");
    expect(shown).not.toContain("9001");
  });
});
