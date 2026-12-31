import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

vi.mock("@fluxcore/i18n/server", () => ({
  getTranslation: () => (key: string) => key,
  detectLanguage: () => "en",
}));

import Fastify, { type FastifyInstance } from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifyRateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { globalRateLimitOptions, rateLimits } from "../../../src/server/shared/rateLimit.js";
import { setClientCacheHeaders } from "../../../src/server/shared/clientCache.js";

// The real plugin and options, with a small ceiling so the tests can reach it.
const MAX = 3;
let root: string;

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  await app.register(fastifyCookie, { secret: "s".repeat(32) });
  await app.register(fastifyRateLimit, { ...globalRateLimitOptions, max: MAX });
  await app.register(fastifyStatic, {
    root,
    prefix: "/",
    wildcard: false,
    setHeaders: setClientCacheHeaders,
  });
  app.get("/api/data", async () => ({ ok: true }));
  app.get("/auth/me", async () => ({ ok: true }));
  app.get("/api/i18n/:lng/:ns", { config: rateLimits.translations }, async () => ({}));
  await app.ready();
  return app;
}

const statuses = async (app: FastifyInstance, url: string, times: number) => {
  const seen: number[] = [];
  for (let i = 0; i < times; i++) seen.push((await app.inject({ url })).statusCode);
  return seen;
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "client-"));
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "assets", "index-abc123.js"), "1");
  writeFileSync(join(root, "index.html"), "<p>app</p>");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("what counts against the rate limit", () => {
  it("does not count the app's own files, so opening many tabs cannot lock anyone out", async () => {
    const app = await buildApp();
    expect(new Set(await statuses(app, "/assets/index-abc123.js", MAX * 4))).toEqual(new Set([200]));
    expect(new Set(await statuses(app, "/index.html", MAX * 4))).toEqual(new Set([200]));
    expect(await statuses(app, "/api/data", MAX)).toEqual([200, 200, 200]);
    await app.close();
  });

  it("keeps translations from using up the budget for data", async () => {
    const app = await buildApp();
    expect(new Set(await statuses(app, "/api/i18n/de/common", 42))).toEqual(new Set([200]));
    expect(await statuses(app, "/api/data", MAX)).toEqual([200, 200, 200]);
    await app.close();
  });

  it.each(["/api/data", "/auth/me", "/%61pi/data"])("still limits %s", async (url) => {
    const app = await buildApp();
    expect(await statuses(app, url, MAX + 1)).toEqual([200, 200, 200, 429]);
    await app.close();
  });
});

describe("client file caching", () => {
  it("keeps hashed assets for good, and rechecks the page that points at them", async () => {
    const app = await buildApp();
    const asset = await app.inject({ url: "/assets/index-abc123.js" });
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    const page = await app.inject({ url: "/index.html" });
    expect(page.headers["cache-control"]).not.toContain("immutable");
    await app.close();
  });
});
