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
  getModCaseByNumber,
  getModCases,
  getModCaseStats,
  recordUnbanFailure,
  updateModCase,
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
    await getPrisma().modCaseCounter.deleteMany();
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

  it("hides a failed tempban until its retry is due, then offers it again", async () => {
    const ban = await addCase("tempban", "g1", new Date(Date.now() - 1000));
    const later = new Date(Date.now() + DAY);
    expect(await recordUnbanFailure(ban, { error: "down", retryAt: later })).toBe(true);
    expect(await getExpiredTempbans()).toEqual([]);
    expect(await getModCaseById(ban.id, "g1")).toMatchObject({
      active: true,
      unbanAttempts: 1,
      unbanRetryAt: later,
      unbanError: "down",
      unbanFailedAt: null,
    });

    await getPrisma().modCase.update({
      where: { id: ban.id },
      data: { unbanRetryAt: new Date(Date.now() - 1000) },
    });
    expect((await getExpiredTempbans()).map((c) => c.id)).toEqual([ban.id]);
  });

  it("closes the case when giving up, so it can be deleted and is not counted", async () => {
    const ban = await addCase("tempban", "g1", new Date(Date.now() - 1000));
    expect(await recordUnbanFailure(ban, { error: "down", retryAt: null })).toBe(true);
    const closed = await getModCaseById(ban.id, "g1");
    expect(closed).toMatchObject({ active: false, unbanAttempts: 1, unbanRetryAt: null, unbanError: "down" });
    expect(closed?.unbanFailedAt).toBeInstanceOf(Date);
    expect((await getModCaseStats("g1")).activeTempbans).toBe(0);
    expect(await deleteModCase(ban.id, "g1")).toBe("deleted");
  });

  it("counts one attempt once when two checks overlap", async () => {
    const ban = await addCase("tempban", "g1", new Date(Date.now() - 1000));
    const failure = { error: "down", retryAt: new Date(Date.now() + DAY) };
    const recorded = await Promise.all([recordUnbanFailure(ban, failure), recordUnbanFailure(ban, failure)]);
    expect(recorded.sort()).toEqual([false, true]);
    expect((await getModCaseById(ban.id, "g1"))?.unbanAttempts).toBe(1);
  });

  it("does not reopen or re-fail a case that has already been closed", async () => {
    const ban = await addCase("tempban", "g1", new Date(Date.now() - 1000));
    await deactivateModCase(ban.id);
    expect(await recordUnbanFailure(ban, { error: "down", retryAt: null })).toBe(false);
    expect((await getModCaseById(ban.id, "g1"))?.unbanFailedAt).toBeNull();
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

  it("keeps every earlier reason with who changed it", async () => {
    const kick = await createModCase({ guildId: "g1", targetId: "u1", moderatorId: "m1", action: "kick", reason: "One" });
    await updateModCase(kick.id, "g1", { reason: "Two", editorId: "e1" });
    await updateModCase(kick.id, "g1", { reason: "Three", editorId: "e2" });
    await updateModCase(kick.id, "g1", { reason: "Three", editorId: "e3" });

    const [listed] = (await getModCases("g1")).cases;
    expect(listed.reason).toBe("Three");
    expect(listed.edits.map((e) => [e.editorId, e.previousReason])).toEqual([["e2", "Two"], ["e1", "One"]]);

    expect(await deleteModCase(kick.id, "g1")).toBe("deleted");
    expect(await getPrisma().modCaseEdit.count()).toBe(0);
  });

  it("does not edit another guild's case", async () => {
    const kick = await addCase("kick", "g2");
    expect(await updateModCase(kick.id, "g1", { reason: "Mine now", editorId: "e1" })).toBeNull();
    expect((await getModCaseById(kick.id, "g2"))?.reason).toBeNull();
  });

  it("filters by moderator and date, and sorts either way", async () => {
    const at = async (moderatorId: string, day: string) => {
      const row = await createModCase({ guildId: "g1", targetId: "u1", moderatorId, action: "ban" });
      await getPrisma().modCase.update({ where: { id: row.id }, data: { createdAt: new Date(day) } });
      return row.id;
    };
    const friday = await at("m1", "2026-12-25T12:00:00Z");
    const saturday = await at("m1", "2026-12-26T00:00:00Z");
    const other = await at("m2", "2026-12-26T12:00:00Z");
    const monday = await at("m1", "2026-12-28T00:00:00Z");
    const ids = async (filters: Parameters<typeof getModCases>[1]) =>
      (await getModCases("g1", filters)).cases.map((c) => c.id);

    expect(await ids({ moderatorId: "m2" })).toEqual([other]);
    const weekend = { from: new Date("2026-12-26T00:00:00Z"), to: new Date("2026-12-28T00:00:00Z") };
    expect(await ids(weekend)).toEqual([other, saturday]);
    expect(await ids({ order: "asc" })).toEqual([friday, saturday, other, monday]);
  });

  it("numbers each server's cases from 1", async () => {
    const numbers = [];
    for (const guild of ["g1", "g1", "g2", "g1"]) numbers.push((await addCase("kick", guild)).number);
    expect(numbers).toEqual([1, 2, 1, 3]);
    expect((await getModCaseByNumber(1, "g2"))?.guildId).toBe("g2");
    expect(await getModCaseByNumber(3, "g2")).toBeNull();
  });

  it("never gives two cases the same number, even at once", async () => {
    const made = await Promise.all(Array.from({ length: 12 }, () => addCase("kick", "busy")));
    expect(made.map((c) => c.number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
  });

  it("does not reuse a deleted case's number", async () => {
    await addCase("kick");
    const last = await addCase("kick");
    await deleteModCase(last.id, "g1");
    expect((await addCase("kick")).number).toBe(3);
  });
});
