import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const logger = vi.hoisted(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@fluxcore/utils", () => ({ logger }));

import { BOT_TASK_FAILURES } from "../../../../../packages/systems/src/bridge/types.js";
import { handleError } from "../../../src/server/shared/errorHandler.js";
import type { Problem } from "../../../src/server/shared/problem.js";

const SERVER = join(__dirname, "../../../src/server");
const LOCALES = join(__dirname, "../../../../../packages/i18n/src/locales/en");

function text(errorKey: string): unknown {
  const [file, path] = errorKey.split(":");
  const texts: unknown = JSON.parse(readFileSync(join(LOCALES, `${file}.json`), "utf8"));
  return path.split(".").reduce<unknown>((at, part) => (at && typeof at === "object" ? Reflect.get(at, part) : at), texts);
}

describe("every error the server answers with", () => {
  const code = globSync("**/*.ts", { cwd: SERVER })
    .map((file) => ({ file, source: readFileSync(join(SERVER, file), "utf8") }));

  it("goes through problem(), so the dashboard can show it in the reader's language", () => {
    const bare = code.flatMap(({ file, source }) =>
      [...source.matchAll(/^.*\.send\(\{\s*error\b.*$/gm)].map(([line]) => `${file}: ${line.trim()}`),
    );
    expect(bare).toEqual([]);
  });

  it("names a text that exists", () => {
    const keys = code.flatMap(({ source }) => [...source.matchAll(/problem\(\s*"([^"]+:[^"]+)"/g)].map(([, key]) => key));
    expect(keys.length).toBeGreaterThan(50);
    const all = [
      ...keys,
      ...BOT_TASK_FAILURES.map((reason) => `errors:bot.${reason}`),
      "errors:validation.invalidRequest",
      "errors:server.internal",
    ];
    expect([...new Set(all)].filter((key) => typeof text(key) !== "string")).toEqual([]);
  });
});

describe("what a route did not handle itself", () => {
  const app = Fastify();
  app.setErrorHandler(handleError);
  app.post(
    "/named",
    { schema: { body: { type: "object", required: ["name"], properties: { name: { type: "string" } } } } },
    async () => "ok",
  );
  app.get("/broken", async () => {
    throw new Error("connect ECONNREFUSED postgres:5432");
  });
  app.get("/limited", async () => {
    throw { statusCode: 429, error: "Too many requests", errorKey: "errors:server.rateLimited" };
  });
  beforeEach(() => vi.clearAllMocks());

  it("says which input the schema refused, to developers only", async () => {
    const res = await app.inject({ method: "POST", url: "/named", payload: {} });
    expect(res.statusCode).toBe(400);
    expect(res.json<Problem>()).toEqual({
      error: "body must have required property 'name'",
      errorKey: "errors:validation.invalidRequest",
    });
  });

  it("logs a crash, and tells nobody outside what it was", async () => {
    const res = await app.inject("/broken");
    expect(res.statusCode).toBe(500);
    expect(res.json<Problem>()).toEqual({ error: "Internal Server Error", errorKey: "errors:server.internal" });
    expect(logger.error).toHaveBeenCalledWith("GET /broken failed", expect.objectContaining({ message: expect.stringContaining("ECONNREFUSED") }));
  });

  it("passes the rate limiter's answer on", async () => {
    const res = await app.inject("/limited");
    expect(res.statusCode).toBe(429);
    expect(res.json<Problem>().errorKey).toBe("errors:server.rateLimited");
  });
});
