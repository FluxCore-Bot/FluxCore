import { describe, it, expect, vi } from "vitest";

vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { executeCustomCommand } from "../../src/customCommands/executor.js";
import type { CustomCommand } from "../../src/customCommands/types.js";

const command: CustomCommand = {
  id: 1, guildId: "g", name: "hi", triggerType: "command",
  response: { type: "text", content: "Hello {user.name} @everyone" }, actions: [], enabled: true,
  cooldown: 0, allowedRoles: [], allowedChannels: [], deletesTrigger: false, dmResponse: false,
  createdBy: "o", createdAt: new Date(),
};

describe("custom command replies", () => {
  it.each([false, true])("can only mention the member who triggered them (DM: %s)", async (dmResponse) => {
    const send = vi.fn().mockResolvedValue(undefined);
    const message = {
      author: { id: "u1", displayName: "@everyone", send },
      channel: { name: "general", send },
      channelId: "c1", guild: { name: "S", memberCount: 1 }, member: null, deletable: false,
    };
    await executeCustomCommand({ ...command, dmResponse }, message as never);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ allowedMentions: { parse: [], users: ["u1"] } }),
    );
  });

  it("still replies and gives the role when a picture is not a link", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const add = vi.fn().mockResolvedValue(undefined);
    const message = {
      author: { id: "u1", displayName: "Ada", send },
      channel: { name: "general", send },
      channelId: "c1", guild: { name: "S", memberCount: 1 }, member: { roles: { add } }, deletable: false,
    };
    const embed = { title: "Rules", thumbnail: "{user.avatar}", image: "https://cdn.test/{userId}.png" };
    await executeCustomCommand(
      { ...command, response: { type: "embed", embed }, actions: [{ type: "addRole", roleId: "r1" }] },
      message as never,
    );
    const sent = send.mock.calls[0][0].embeds[0].toJSON();
    expect(sent).toMatchObject({ title: "Rules", image: { url: "https://cdn.test/u1.png" } });
    expect(sent.thumbnail).toBeUndefined();
    expect(add).toHaveBeenCalledWith("r1");
  });
});
