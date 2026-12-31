import { describe, it, expect } from "vitest";
import {
  caseStatus,
  formatDuration,
  formatTimeUntil,
} from "../../../../src/client/features/moderation/lib/caseStatus";
import { parseUserId } from "../../../../src/client/features/moderation/components/MemberFilter";
import type { ModCase } from "../../../../src/client/shared/lib/schemas";

const NOW = Date.parse("2026-06-10T12:00:00.000Z");
const PAST = "2026-06-09T12:00:00.000Z";
const FUTURE = "2026-06-13T12:00:00.000Z";

function status(overrides: Partial<ModCase>) {
  return caseStatus(
    {
      id: 1, number: 1, guildId: "g", targetId: "t", moderatorId: "m", action: "tempban", reason: null,
      duration: null, expiresAt: FUTURE, active: true, createdAt: PAST, unbanFailedAt: null,
      edits: [],
      ...overrides,
    },
    NOW,
  );
}

describe("caseStatus", () => {
  it("tracks a tempban by whether the bot has lifted it", () => {
    expect(status({})).toBe("running");
    expect(status({ expiresAt: PAST })).toBe("overdue");
    expect(status({ expiresAt: PAST, active: false })).toBe("ended");
    expect(status({ expiresAt: PAST, active: false, unbanFailedAt: PAST })).toBe("unbanFailed");
  });

  it("ends a timeout by the clock, since its row stays active", () => {
    expect(status({ action: "timeout" })).toBe("running");
    expect(status({ action: "timeout", expiresAt: PAST })).toBe("ended");
  });

  it("claims nothing about actions without an end", () => {
    expect(status({ action: "ban", expiresAt: null })).toBeNull();
    expect(status({ action: "kick", expiresAt: null })).toBeNull();
    expect(status({ expiresAt: null })).toBeNull();
  });
});

describe("time formatting", () => {
  it("uses the largest exact unit for durations", () => {
    expect(formatDuration(604_800, "en")).toBe("7 days");
    expect(formatDuration(3_600, "en")).toBe("1 hour");
    expect(formatDuration(90, "en")).toBe("90 seconds");
    expect(formatDuration(604_800, "de")).toBe("7 Tage");
  });

  it("describes the time left in the reader's language", () => {
    expect(formatTimeUntil(FUTURE, NOW, "en")).toBe("in 3 days");
    expect(formatTimeUntil(FUTURE, NOW, "de")).toBe("in 3 Tagen");
  });
});

describe("parseUserId", () => {
  it("reads ids and mentions, and leaves names alone", () => {
    expect(parseUserId(" 284719203847561200 ")).toBe("284719203847561200");
    expect(parseUserId("<@284719203847561200>")).toBe("284719203847561200");
    expect(parseUserId("<@!284719203847561200>")).toBe("284719203847561200");
    expect(parseUserId("ada")).toBeNull();
    expect(parseUserId("12345")).toBeNull();
    expect(parseUserId("<@284719203847561200")).toBeNull();
  });
});
