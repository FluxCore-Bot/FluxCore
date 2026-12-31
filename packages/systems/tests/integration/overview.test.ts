/** Integration tests: the counts on the Overview page. Uses a REAL PostgreSQL database. */
import { afterAll, beforeAll, expect, it } from "vitest";
import { getPrisma } from "@fluxcore/database";
import { getOverviewCounts } from "../../src/overview.js";
import { setupTestDatabase, teardownTestDatabase } from "../helpers/db.js";

const G = "overview-guild";
const ALL = { tickets: true, suggestions: true, cases: true, warnings: true, security: true, rules: true };

beforeAll(async () => {
  await setupTestDatabase();
  const prisma = getPrisma();
  const old = new Date(Date.now() - 2 * 86_400_000);
  for (const guildId of [G, "overview-other"]) {
    const base = { guildId, userId: "u1" };
    await prisma.ticket.createMany({
      data: ["open", "claimed", "closed"].map((status) => ({ ...base, channelId: `${guildId}-${status}`, status })),
    });
    await prisma.suggestion.createMany({
      data: ["pending", "pending", "approved"].map((status) => ({ ...base, content: "x", status })),
    });
    await prisma.warning.createMany({
      data: [new Date(), old].map((createdAt) => ({ ...base, moderatorId: "m", reason: "x", createdAt })),
    });
    const log = { guildId, ruleId: 1, ruleName: "r", eventType: "memberJoin", actionType: "sendMessage" };
    await prisma.actionLog.createMany({
      data: [
        { ...log, success: false },
        { ...log, success: true },
        { ...log, success: false, executedAt: old },
      ],
    });
    await prisma.raidEvent.create({ data: { guildId, eventType: "lockdown", details: '{"action":"activate"}' } });
  }
});
afterAll(() => teardownTestDatabase());

it("counts this server's open work and its last 24 hours", async () => {
  expect(await getOverviewCounts(G, ALL)).toEqual({
    openTickets: 1,
    pendingSuggestions: 2,
    recentCases: 0,
    recentWarnings: 1,
    securityEvents: 1,
    failedRules: 1,
    lockdownActive: true,
  });
});

it("answers null, not zero, for what may not be seen", async () => {
  const counts = await getOverviewCounts(G, { ...ALL, tickets: false, security: false });
  expect(counts).toMatchObject({ openTickets: null, securityEvents: null, lockdownActive: null, recentWarnings: 1 });
});
