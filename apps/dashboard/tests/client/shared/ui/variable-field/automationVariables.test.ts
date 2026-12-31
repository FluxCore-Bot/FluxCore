import { describe, it, expect } from "vitest";
import { buildAutomationVariables } from "../../../../../src/client/shared/ui/variable-field/automationVariables";

const constants = {
  eventTypeVariables: {
    memberJoin: ["{user}", "{guild}", "{guild.memberCount}"],
    memberBanned: ["{user}", "{ban.reason}"],
  },
};
const describeToken = (token: string) => `about ${token}`;

describe("buildAutomationVariables", () => {
  it("returns descriptors for the event's tokens with their descriptions", () => {
    const vars = buildAutomationVariables(constants, "memberJoin", describeToken);
    expect(vars.map((v) => v.token)).toEqual(["{user}", "{guild}", "{guild.memberCount}"]);
    expect(vars[0].description).toBe("about {user}");
    expect(vars.find((v) => v.token === "{guild}")?.realKey).toBe("serverName");
  });
  it("includes event-only tokens like {ban.reason} for memberBanned", () => {
    expect(buildAutomationVariables(constants, "memberBanned", describeToken).map((v) => v.token)).toContain("{ban.reason}");
  });
  it("excludes {ban.reason} for memberJoin (event scoping)", () => {
    expect(buildAutomationVariables(constants, "memberJoin", describeToken).map((v) => v.token)).not.toContain("{ban.reason}");
  });
  it("returns [] for an unknown event type", () => {
    expect(buildAutomationVariables(constants, "nope", describeToken)).toEqual([]);
  });
});
