import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { PRODUCTION_ENV } from "./env";

// Without this the tests would read the developer's own .env.
vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));

describe("loadConfig — DASHBOARD_SESSION_SECRET", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...PRODUCTION_ENV };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.resetModules();
  });

  it("throws in production when DASHBOARD_SESSION_SECRET is missing", async () => {
    delete process.env.DASHBOARD_SESSION_SECRET;
    await expect(import("../src/index.js")).rejects.toThrow(
      /DASHBOARD_SESSION_SECRET is required/,
    );
  });

  it("uses provided DASHBOARD_SESSION_SECRET in production", async () => {
    process.env.DASHBOARD_SESSION_SECRET = "a".repeat(64);
    const mod = await import("../src/index.js");
    expect(mod.config.dashboardSessionSecret).toBe("a".repeat(64));
  });

  it("generates an ephemeral secret in development with a warning", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.DASHBOARD_SESSION_SECRET;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const mod = await import("../src/index.js");
    expect(mod.config.dashboardSessionSecret).toMatch(/^[0-9a-f]{64}$/);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("DASHBOARD_SESSION_SECRET"),
    );
    warn.mockRestore();
  });
});

describe("loadConfig — DASHBOARD_PUBLIC_URL", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...PRODUCTION_ENV };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.resetModules();
  });

  it("throws in production when DASHBOARD_PUBLIC_URL is missing", async () => {
    delete process.env.DASHBOARD_PUBLIC_URL;
    await expect(import("../src/index.js")).rejects.toThrow(
      /DASHBOARD_PUBLIC_URL is required/,
    );
  });

  it("rejects DASHBOARD_PUBLIC_URL without https in production", async () => {
    process.env.DASHBOARD_PUBLIC_URL = "http://example.com";
    await expect(import("../src/index.js")).rejects.toThrow(/DASHBOARD_PUBLIC_URL must use https/);
  });

  it("accepts a valid https URL", async () => {
    const mod = await import("../src/index.js");
    expect(mod.config.dashboardPublicUrl).toBe("https://dash.example.com");
  });

  it("defaults to http://localhost:PORT in development", async () => {
    process.env.NODE_ENV = "development";
    process.env.DASHBOARD_PORT = "3000";
    delete process.env.DASHBOARD_PUBLIC_URL;
    const mod = await import("../src/index.js");
    expect(mod.config.dashboardPublicUrl).toBe("http://localhost:3000");
  });
});

describe("config docsUrl", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { NODE_ENV: "development", DISCORD_TOKEN: "t", CLIENT_ID: "c" };
    delete process.env.DOCS_URL;
  });
  afterEach(() => {
    process.env = originalEnv;
  });

  it("is undefined unless set, so no help link points nowhere", async () => {
    expect((await import("../src/index.js")).config.docsUrl).toBeUndefined();
  });

  it("drops a trailing slash", async () => {
    process.env.DOCS_URL = "https://docs.example.com/";
    expect((await import("../src/index.js")).config.docsUrl).toBe("https://docs.example.com");
  });

  it.each(["docs", "javascript:alert(1)"])("rejects %s", async (url) => {
    process.env.DOCS_URL = url;
    await expect(import("../src/index.js")).rejects.toThrow(/DOCS_URL/);
  });
});
