import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A developer's .env must not fill in what production leaves out.
vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));
vi.mock("dotenv/config", () => ({}));

const root = new URL("../../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const compose = read("docker-compose.prod.yml");

/** The indented block under `key:` at the given depth. */
function block(source: string, key: string, depth: number): string {
  const lines = source.split("\n");
  const start = lines.indexOf(`${" ".repeat(depth)}${key}:`);
  if (start === -1) return "";
  const end = lines.findIndex(
    (line, i) => i > start && line.trim() !== "" && line.search(/\S/) <= depth,
  );
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}
const list = (source: string) => [...source.matchAll(/^\s*- (.+)$/gm)].map((m) => m[1]);
/** What Compose passes on when the operator sets none of the optional variables. */
function withDefaults(value: string): string {
  const next = value.replace(/\$\{\w+:-([^${}]*)\}/g, "$1");
  return next === value ? value : withDefaults(next);
}
const service = (name: string) => block(block(compose, "services", 0), name, 2);

describe.each(["bot", "dashboard"])("the production %s", (name) => {
  const env = [...block(service(name), "environment", 4).matchAll(/^\s+([A-Z_]+): (.+)$/gm)];
  const original = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = {};
    for (const [, key, value] of env) {
      // Secrets are files in the container; here only their presence matters.
      if (key.endsWith("_FILE")) process.env[key.slice(0, -5)] = "x".repeat(40);
      else process.env[key] = withDefaults(value);
    }
  });
  afterEach(() => {
    process.env = original;
  });

  it("is given every setting it refuses to start without", async () => {
    const { config } = await import("../../../config/src/index.js");
    expect(config.dashboardPublicUrl).toBe("https://localhost");
  });

  it("can reach Discord", () => {
    const outside = list(block(service(name), "networks", 4)).filter(
      (network) => !block(block(compose, "networks", 0), network, 2).includes("internal: true"),
    );
    expect(outside).not.toEqual([]);
  });

  it("shares uploaded images and may write them", () => {
    expect(list(block(service(name), "volumes", 4))).toContain("uploads:/data/uploads");
    const stage = read("Dockerfile").split(`AS production-${name}\n`)[1].split("\nFROM ")[0];
    expect(stage).toContain("chown node:node /data/uploads");
  });

  it("ships every workspace package it depends on", () => {
    const stage = read("Dockerfile").split(`AS production-${name}\n`)[1].split("\nFROM ")[0];
    const needed = [...read(`apps/${name}/package.json`).matchAll(/"@fluxcore\/(\w+)": "workspace/g)];
    expect(needed.length).toBeGreaterThan(0);
    for (const [, pkg] of needed) {
      expect(stage).toContain(`/app/packages/${pkg}/dist`);
    }
  });
});

describe("the database address", () => {
  const original = process.env;
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    process.env = original;
  });

  it("is the same for migrations and the app, whatever is in the password", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "fluxcore-")), "postgres_password");
    writeFileSync(file, "a/b+c=:@d\n");
    const pieces = { POSTGRES_HOST: "postgres", POSTGRES_DB: "fluxcore", POSTGRES_USER: "fluxcore" };
    process.env = { ...pieces, POSTGRES_PASSWORD_FILE: file, DISCORD_TOKEN: "t", CLIENT_ID: "1" };
    const migrations = (await import("../../../database/prisma.config.js")).default.datasource?.url;

    await import("../../../config/src/index.js");
    expect(process.env.DATABASE_URL).toBe(migrations);
    const url = new URL(migrations ?? "");
    expect(url.host).toBe("postgres:5432");
    expect(decodeURIComponent(url.password)).toBe("a/b+c=:@d");
  });
});

it("mounts the database where Postgres 18 expects it", () => {
  expect(list(block(service("postgres"), "volumes", 4))).toEqual(["pgdata:/var/lib/postgresql"]);
});
