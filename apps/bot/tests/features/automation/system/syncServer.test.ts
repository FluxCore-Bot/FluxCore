import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const PORT = 38471;
const SECRET = "shared-secret";
const config = vi.hoisted(() => ({
  botSyncPort: 38471,
  botSyncSecret: "shared-secret",
  botSyncUrl: "http://127.0.0.1:38471" as string | undefined,
}));
vi.mock("@fluxcore/config", () => ({ config }));
vi.mock("@fluxcore/utils", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const mocks = vi.hoisted(() => ({ run: vi.fn(), invalidate: vi.fn() }));
vi.mock("@fluxcore/systems/bridge/run", () => ({ runBotTask: mocks.run }));
vi.mock("@fluxcore/systems/actions/cacheSync", () => ({ applyInvalidation: mocks.invalidate }));

import { startSyncServer, stopSyncServer } from "../../../../src/features/automation/system/syncServer.js";
// The dashboard's real side of the conversation, so the two cannot drift apart.
import { askBot } from "../../../../../../packages/systems/src/bridge/client.js";

const client = { user: { id: "bot" } };
const task = { type: "ticket.close", guildId: "g1", id: 9, userId: "u1" } as const;
const post = (path: string, body: string, secret = SECRET) =>
  fetch(`http://127.0.0.1:${PORT}${path}`, { method: "POST", headers: { "X-Sync-Secret": secret }, body });

beforeAll(async () => {
  startSyncServer(client as never);
  await vi.waitFor(async () => expect((await fetch(`http://127.0.0.1:${PORT}/`)).status).toBe(404));
});
afterAll(() => stopSyncServer());
beforeEach(() => {
  vi.resetAllMocks();
  config.botSyncUrl = `http://127.0.0.1:${PORT}`;
});

describe("asking the bot to do something", () => {
  it("passes the task on and brings back what happened", async () => {
    mocks.run.mockResolvedValue({ ok: true, warning: "cannotPost", channelId: "c1" });
    expect(await askBot(task)).toEqual({ ok: true, warning: "cannotPost", channelId: "c1" });
    expect(mocks.run).toHaveBeenCalledWith(client, task);

    mocks.run.mockResolvedValue({ ok: false, reason: "channelMissing" });
    expect(await askBot(task)).toEqual({ ok: false, reason: "channelMissing" });
  });

  it("is a failure when the bot is down, not configured, or crashes", async () => {
    mocks.run.mockRejectedValue(new Error("bug"));
    expect(await askBot(task)).toEqual({ ok: false, reason: "failed" });
    config.botSyncUrl = "http://127.0.0.1:1";
    expect(await askBot(task)).toEqual({ ok: false, reason: "unreachable" });
    config.botSyncUrl = undefined;
    expect(await askBot(task)).toEqual({ ok: false, reason: "unreachable" });
  });
});

describe("sync server", () => {
  it("does nothing without the shared secret", async () => {
    for (const secret of ["", "wrong", "shared-secreT"]) {
      expect((await post("/tasks", JSON.stringify(task), secret)).status).toBe(401);
    }
    expect(mocks.run).not.toHaveBeenCalled();
  });

  it("refuses broken and oversized requests", async () => {
    expect((await post("/tasks", "{")).status).toBe(400);
    expect((await post("/tasks", JSON.stringify({ type: "x" }))).status).toBe(400);
    const status = await post("/tasks", "x".repeat(20_000)).then((r) => r.status, () => 413);
    expect(status).toBe(413);
    expect(mocks.run).not.toHaveBeenCalled();
  });

  it("reloads what the dashboard changed", async () => {
    const body = JSON.stringify({ guildId: "g1", action: "reloadAntiRaid" });
    expect((await post("/cache/invalidate", body)).status).toBe(200);
    expect(mocks.invalidate).toHaveBeenCalledWith("g1", "reloadAntiRaid");
  });
});
