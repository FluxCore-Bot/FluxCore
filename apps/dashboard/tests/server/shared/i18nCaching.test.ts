import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { registerI18n } from "../../../src/server/shared/i18n.js";

let app: FastifyInstance;
beforeAll(async () => {
  app = Fastify();
  await registerI18n(app);
  await app.ready();
});
afterAll(() => app.close());

describe("translation file caching", () => {
  it("lets browsers keep a versioned file for good", async () => {
    const res = await app.inject({ url: "/api/i18n/de/moderation?v=abc123" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  });

  it("makes them recheck an unversioned one, which could be missing new text", async () => {
    const res = await app.inject({ url: "/api/i18n/de/moderation" });
    expect(res.headers["cache-control"]).toBe("no-cache");
  });

  it("never marks a failure as cacheable", async () => {
    for (const url of ["/api/i18n/xx/common?v=1", "/api/i18n/en/nope?v=1"]) {
      const res = await app.inject({ url });
      expect(res.statusCode).toBe(404);
      expect(res.headers["cache-control"]).toBeUndefined();
    }
  });
});
