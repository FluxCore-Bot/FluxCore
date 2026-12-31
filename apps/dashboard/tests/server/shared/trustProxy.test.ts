import { readFileSync } from "node:fs";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { serverOptions, trustNearestProxy } from "../../../src/server/shared/trustProxy.js";

async function seenAddress(remoteAddress: string, forwardedFor?: string): Promise<string> {
  const app = Fastify(serverOptions);
  app.get("/", async (request) => ({ ip: request.ip }));
  const res = await app.inject({
    url: "/",
    remoteAddress,
    headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
  });
  await app.close();
  return res.json<{ ip: string }>().ip;
}

describe("client address behind the reverse proxy", () => {
  it.each(["172.18.0.3", "::ffff:172.18.0.3", "10.0.0.4", "192.168.1.2", "127.0.0.1", "::1", "fd00::3"])(
    "uses the forwarded address when the proxy is at %s",
    async (proxy) => {
      expect(await seenAddress(proxy, "203.0.113.7")).toBe("203.0.113.7");
    },
  );

  it("tells two visitors behind the same proxy apart", async () => {
    const first = await seenAddress("172.18.0.3", "203.0.113.7");
    const second = await seenAddress("172.18.0.3", "198.51.100.9");
    expect(first).not.toBe(second);
  });

  it("ignores an address the visitor put in the header themselves", async () => {
    expect(await seenAddress("172.18.0.3", "6.6.6.6, 203.0.113.7")).toBe("203.0.113.7");
  });

  it("does not trust a second proxy, even a private one", async () => {
    expect(await seenAddress("172.18.0.3", "6.6.6.6, 10.0.0.9")).toBe("10.0.0.9");
  });

  it.each(["203.0.113.50", "172.32.0.1", "2001:db8::1"])(
    "ignores the header from a direct visitor at %s",
    async (visitor) => {
      expect(await seenAddress(visitor, "6.6.6.6")).toBe(visitor);
    },
  );

  it("uses the connection address when there is no header", async () => {
    expect(await seenAddress("172.18.0.3")).toBe("172.18.0.3");
  });

  it("does not trust something that is not an address", () => {
    expect(trustNearestProxy("unknown", 0)).toBe(false);
  });

  // createApp() connects to the database, so check the wiring in the source.
  it("is what the server is created with", () => {
    const source = readFileSync(new URL("../../../src/server/index.ts", import.meta.url), "utf8");
    expect(source).toMatch(/Fastify\(serverOptions\)/);
  });
});
