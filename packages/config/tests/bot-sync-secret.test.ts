import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { PRODUCTION_ENV } from "./env";

// Without this the tests would read the developer's own .env.
vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));

describe("BOT_SYNC_SECRET", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...PRODUCTION_ENV };
    delete process.env.BOT_SYNC_SECRET;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("derives one in development", async () => {
    process.env.NODE_ENV = "development";
    const { config } = await import("../src/index");
    expect(config.botSyncSecret).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives the bot and the dashboard the same secret in development", async () => {
    process.env.NODE_ENV = "development";
    const first = (await import("../src/index")).config.botSyncSecret;
    vi.resetModules();
    expect((await import("../src/index")).config.botSyncSecret).toBe(first);

    vi.resetModules();
    process.env.DISCORD_TOKEN = "another-bot";
    expect((await import("../src/index")).config.botSyncSecret).not.toBe(first);
  });

  it("throws in production when unset", async () => {
    await expect(import("../src/index")).rejects.toThrow(/BOT_SYNC_SECRET is required/);
  });

  it("uses provided value in production", async () => {
    process.env.BOT_SYNC_SECRET = "a".repeat(64);
    const { config } = await import("../src/index");
    expect(config.botSyncSecret).toBe("a".repeat(64));
  });

  it("rejects too-short values in production", async () => {
    process.env.BOT_SYNC_SECRET = "tooshort";
    await expect(import("../src/index")).rejects.toThrow(/BOT_SYNC_SECRET must be at least 32/);
  });
});
