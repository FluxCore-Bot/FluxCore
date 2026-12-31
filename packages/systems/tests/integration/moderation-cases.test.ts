/**
 * Integration tests: moderation case totals and deletion.
 *
 * The tempban scheduler finds bans to lift through the case row, so deleting an
 * active tempban would make it permanent. Uses a REAL PostgreSQL database.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { getPrisma } from "@fluxcore/database";
import {
  createModCase,
  deactivateModCase,
  deleteModCase,
  getExpiredTempbans,
  getModCaseById,
  getModCases,
  getModCaseStats,
} from "../../src/moderation/persistence.js";
import { setupTestDatabase, teardownTestDatabase } from "../helpers/db.js";
import type { ModAction } from "../../src/moderation/types.js";

const DAY = 24 * 60 * 60 * 1000;

function addCase(action: ModAction, guildId = "g1", expiresAt?: Date) {
  return createModCase({ guildId, targetId: "u1", moderatorId: "m1", action, expiresAt });
}

describe("moderation cases", () => {
  beforeAll(() => setupTestDatabase());
  beforeEach(async () => {
    await getPrisma().modCase.deleteMany();
  });
  afterAll(() => teardownTestDatabase());

  it("keeps an active tempban so the scheduler can still lift it", async () => {
    const ban = await addCase("tempban", "g1", new Date(Date.now() - 1000));
    expect(await deleteModCase(ban.id, "g1")).toBe("active_tempban");
    expect((await getExpiredTempbans()).map((c) => c.id)).toEqual([ban.id]);
  });

  it("deletes a tempban once it has ended", async () => {
    const ban = await addCase("tempban", "g1", new Date(Date.now() - 1000));
    await deactivateModCase(ban.id);
    expect(await deleteModCase(ban.id, "g1")).toBe("deleted");
    expect(await getModCaseById(ban.id, "g1")).toBeNull();
  });

  it("deletes other actions even though their rows are marked active", async () => {
    const kick = await addCase("kick");
    expect(await deleteModCase(kick.id, "g1")).toBe("deleted");
  });

  it("does not touch another guild's case", async () => {
    const kick = await addCase("kick", "g2");
    expect(await deleteModCase(kick.id, "g1")).toBe("not_found");
    expect(await getModCaseById(kick.id, "g2")).not.toBeNull();
  });

  it("counts the whole guild, not one page of it", async () => {
    for (let i = 0; i < 12; i++) await addCase("tempban", "g1", new Date(Date.now() + DAY));
    const ended = await addCase("tempban");
    await deactivateModCase(ended.id);
    const old = await addCase("ban");
    await getPrisma().modCase.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 2 * DAY) },
    });
    await addCase("ban", "g2");

    expect(await getModCaseStats("g1")).toEqual({ total: 14, activeTempbans: 12, last24h: 13 });
    expect((await getModCases("g1", { page: 2 })).cases).toHaveLength(4);
  });

  it("reports zeros for a guild with no cases", async () => {
    expect(await getModCaseStats("empty")).toEqual({ total: 0, activeTempbans: 0, last24h: 0 });
  });
});
