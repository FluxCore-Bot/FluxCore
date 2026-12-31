/**
 * Integration tests: everything on record about one member, and the totals and
 * lockdown state the dashboard reads. Uses a REAL PostgreSQL database.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@fluxcore/database";
import { getLogPage } from "../../src/actions/persistence.js";
import { createRaidEvent, isLockdownInForce } from "../../src/antiraid/persistence.js";
import { createLogEntry } from "../../src/logging/persistence.js";
import { getMemberHistory } from "../../src/moderation/history.js";
import { createModCase } from "../../src/moderation/persistence.js";
import { createWarning, deleteAllWarnings } from "../../src/warnings/persistence.js";
import { setupTestDatabase, teardownTestDatabase } from "../helpers/db.js";

const G = "history-guild";
const ADA = "284719203847561200";
const BOB = "284719203847561201";
const ALL = { cases: true, warnings: true, logs: true, security: true };

beforeAll(() => setupTestDatabase());
beforeEach(async () => {
  const prisma = getPrisma();
  const where = { guildId: G };
  await prisma.modCase.deleteMany({ where });
  await prisma.warning.deleteMany({ where });
  await prisma.logEntry.deleteMany({ where });
  await prisma.raidEvent.deleteMany({ where });
  await prisma.actionLog.deleteMany({ where });
});
afterAll(() => teardownTestDatabase());

/** Records made in the same millisecond have no order to test. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 3));

describe("getMemberHistory", () => {
  beforeEach(async () => {
    for (const userId of [ADA, BOB]) {
      await createModCase({ guildId: G, targetId: userId, moderatorId: "m1", action: "kick", reason: "Raid" });
      await tick();
      await createWarning({ guildId: G, userId, moderatorId: "m1", reason: "Spam" });
      await tick();
      await createLogEntry({ guildId: G, category: "message", eventType: "messageDelete", targetId: userId, content: { content: "buy now" } });
      await tick();
      await createLogEntry({ guildId: G, category: "moderation", eventType: "modKick", targetId: userId });
      await createRaidEvent(G, "account_age", { userIds: [userId], action: "kick", reason: "Too new" });
    }
  });

  it("combines every kind for that member only, newest first, without the logged copy of a case", async () => {
    const { entries, totals } = await getMemberHistory(G, ADA, ALL);
    expect(entries.map((e) => [e.kind, e.type, e.reason])).toEqual([
      ["security", "account_age", "Too new"],
      ["logs", "messageDelete", "buy now"],
      ["warnings", "warn", "Spam"],
      ["cases", "kick", "Raid"],
    ]);
    expect(totals).toEqual({ cases: 1, warnings: 1, logs: 1, security: 1 });
  });

  it("leaves out what the asker may not see, and says so with null", async () => {
    const { entries, totals } = await getMemberHistory(G, ADA, { ...ALL, cases: false, security: false });
    expect(entries.map((e) => e.kind)).toEqual(["logs", "warnings"]);
    expect(totals).toEqual({ cases: null, warnings: 1, logs: 1, security: null });
  });
});

it("returns what it deleted and leaves other members' warnings", async () => {
  await createWarning({ guildId: G, userId: ADA, moderatorId: "m1", reason: "one" });
  await createWarning({ guildId: G, userId: ADA, moderatorId: "m1", reason: "two" });
  await createWarning({ guildId: G, userId: BOB, moderatorId: "m1", reason: "keep" });
  expect((await deleteAllWarnings(G, ADA)).map((w) => w.reason)).toEqual(["one", "two"]);
  expect((await getPrisma().warning.findMany({ where: { guildId: G } })).map((w) => w.reason)).toEqual(["keep"]);
});

it("counts every matching execution, not only the page shown", async () => {
  const log = (ruleName: string, success: boolean, executedAt = new Date()) => ({
    guildId: G, ruleId: 1, ruleName, eventType: "memberJoin", actionType: "sendMessage", success, executedAt,
  });
  await getPrisma().actionLog.createMany({
    data: [
      ...Array.from({ length: 12 }, () => log("Greet newcomers", true)),
      ...Array.from({ length: 3 }, () => log("Greet newcomers", false)),
      log("Other", true),
      log("Greet newcomers", true, new Date(Date.now() - 30 * 86_400_000)),
    ],
  });
  const since = new Date(Date.now() - 86_400_000);
  const page = await getLogPage(G, { rule: "GREET", since, page: 2, limit: 10 });
  expect(page).toMatchObject({ total: 15, failed: 3 });
  expect(page.logs).toHaveLength(5);
});

it("remembers a lockdown until it is lifted, even if the bot restarts", async () => {
  expect(await isLockdownInForce(G)).toBe(false);
  await createRaidEvent(G, "lockdown", { action: "activate" });
  await createRaidEvent(G, "join_spike", { action: "kick" });
  expect(await isLockdownInForce(G)).toBe(true);
  await createRaidEvent(G, "lockdown", { action: "lift" });
  expect(await isLockdownInForce(G)).toBe(false);
});
