import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiscordAPIError } from "discord.js";

const db = vi.hoisted(() => ({
  getRolePanel: vi.fn(),
  updateRolePanelMessageId: vi.fn(),
  updateRolePanel: vi.fn(),
  getTicketPanel: vi.fn(),
  getTicketById: vi.fn(),
  closeTicket: vi.fn(),
  updateTicketPanelMessageId: vi.fn(),
  getTicketSettings: vi.fn(),
  getScheduledMessageById: vi.fn(),
  getGiveaway: vi.fn(),
  claimGiveawayEnd: vi.fn(),
  endGiveaway: vi.fn(),
  updateSuggestionStatus: vi.fn(),
  getSuggestionSettings: vi.fn(),
  getWelcomeConfig: vi.fn(),
  deliverWelcomeMessage: vi.fn(),
  isLockdownInForce: vi.fn(),
  liftLockdown: vi.fn(),
  recordRaidEvent: vi.fn(),
}));
vi.mock("@fluxcore/utils", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  infoEmbed: (title: string, description: string) => ({ title, description }),
}));
vi.mock("../../../src/rolePanel/persistence.js", () => ({
  getRolePanel: db.getRolePanel,
  updatePanelMessageId: db.updateRolePanelMessageId,
  updateRolePanel: db.updateRolePanel,
}));
vi.mock("../../../src/tickets/persistence.js", () => ({
  getTicketPanel: db.getTicketPanel,
  getTicketById: db.getTicketById,
  closeTicket: db.closeTicket,
  updatePanelMessageId: db.updateTicketPanelMessageId,
}));
vi.mock("../../../src/tickets/config.js", () => ({ getTicketSettings: db.getTicketSettings }));
vi.mock("../../../src/scheduled-messages/persistence.js", () => ({
  getScheduledMessageById: db.getScheduledMessageById,
}));
vi.mock("../../../src/giveaways/persistence.js", () => ({
  getGiveaway: db.getGiveaway,
  claimGiveawayEnd: db.claimGiveawayEnd,
  endGiveaway: db.endGiveaway,
}));
vi.mock("../../../src/suggestions/persistence.js", () => ({
  updateSuggestionStatus: db.updateSuggestionStatus,
}));
vi.mock("../../../src/suggestions/config.js", () => ({ getSuggestionSettings: db.getSuggestionSettings }));
vi.mock("../../../src/welcome/config.js", () => ({ getWelcomeConfig: db.getWelcomeConfig }));
vi.mock("../../../src/welcome/send.js", () => ({ deliverWelcomeMessage: db.deliverWelcomeMessage }));

vi.mock("../../../src/antiraid/actions.js", () => ({ liftLockdown: db.liftLockdown }));
vi.mock("../../../src/antiraid/alert.js", () => ({ recordRaidEvent: db.recordRaidEvent }));
vi.mock("../../../src/antiraid/persistence.js", () => ({ isLockdownInForce: db.isLockdownInForce }));

import { runBotTask } from "../../../src/bridge/run.js";

const discordError = (code: number) =>
  new DiscordAPIError({ code, message: "refused" }, code, 403, "POST", "https://discord.test", {});

const message = { id: "m1", edit: vi.fn(), react: vi.fn() };
const channel = {
  id: "c1",
  isTextBased: () => true,
  send: vi.fn(),
  delete: vi.fn(),
  messages: { fetch: vi.fn() },
};
const user = { displayName: "Ada", displayAvatarURL: () => "https://cdn.test/a.png", send: vi.fn() };
const guild = {
  id: "g1",
  name: "Northwind",
  memberCount: 1234,
  iconURL: () => null,
  channels: { cache: new Map([["c1", channel]]) },
  members: { fetch: vi.fn() },
};
const client = {
  guilds: { cache: new Map([["g1", guild]]) },
  users: { fetch: vi.fn() },
};
const run = (task: Record<string, unknown>) => runBotTask(client as never, { guildId: "g1", ...task } as never);

beforeEach(() => {
  vi.resetAllMocks();
  channel.send.mockResolvedValue(message);
  channel.delete.mockResolvedValue(undefined);
  channel.messages.fetch.mockResolvedValue(message);
  user.send.mockResolvedValue(undefined);
  client.users.fetch.mockResolvedValue(user);
});

describe("role panels", () => {
  const panel = {
    id: 5, guildId: "g1", channelId: "c1", messageId: null, name: "Colours", type: "button",
    mode: "toggle", embed: "{}", roles: [{ roleId: "r1", label: "Red" }], maxRoles: null, minRoles: null,
  };

  it("posts a new panel and remembers its message", async () => {
    db.getRolePanel.mockResolvedValue(panel);
    expect(await run({ type: "rolePanel.publish", id: 5 })).toEqual({ ok: true, channelId: "c1" });
    expect(channel.send).toHaveBeenCalledTimes(1);
    expect(db.updateRolePanelMessageId).toHaveBeenCalledWith(5, "m1");
  });

  it("updates a posted panel in place instead of posting a second one", async () => {
    db.getRolePanel.mockResolvedValue({ ...panel, messageId: "m1" });
    expect(await run({ type: "rolePanel.publish", id: 5 })).toMatchObject({ ok: true });
    expect(message.edit).toHaveBeenCalledTimes(1);
    expect(channel.send).not.toHaveBeenCalled();
  });

  it("posts again when the old message was deleted, but only when asked to post", async () => {
    db.getRolePanel.mockResolvedValue({ ...panel, messageId: "gone" });
    channel.messages.fetch.mockRejectedValue(discordError(10008));
    expect(await run({ type: "rolePanel.refresh", id: 5 })).toEqual({ ok: false, reason: "messageMissing" });
    expect(channel.send).not.toHaveBeenCalled();
    expect(await run({ type: "rolePanel.publish", id: 5 })).toMatchObject({ ok: true });
    expect(channel.send).toHaveBeenCalledTimes(1);
  });

  it("adds the reactions members press on a reaction panel", async () => {
    db.getRolePanel.mockResolvedValue({
      ...panel, type: "reaction", roles: [{ roleId: "r1", label: "Red", emoji: "A" }, { roleId: "r2", label: "None" }],
    });
    await run({ type: "rolePanel.publish", id: 5 });
    expect(message.react.mock.calls).toEqual([["A"]]);
  });

  it("says why when Discord refuses", async () => {
    db.getRolePanel.mockResolvedValue(panel);
    channel.send.mockRejectedValue(discordError(50013));
    expect(await run({ type: "rolePanel.publish", id: 5 })).toEqual({ ok: false, reason: "cannotPost" });
    expect(db.updateRolePanelMessageId).not.toHaveBeenCalled();
  });

  it("refuses a panel of another server, a missing channel and an empty panel", async () => {
    db.getRolePanel.mockResolvedValue({ ...panel, guildId: "g2" });
    expect(await run({ type: "rolePanel.publish", id: 5 })).toEqual({ ok: false, reason: "notFound" });
    db.getRolePanel.mockResolvedValue({ ...panel, channelId: "gone" });
    expect(await run({ type: "rolePanel.publish", id: 5 })).toEqual({ ok: false, reason: "channelMissing" });
    db.getRolePanel.mockResolvedValue({ ...panel, roles: [] });
    expect(await run({ type: "rolePanel.publish", id: 5 })).toEqual({ ok: false, reason: "nothingToSend" });
  });
});

describe("tickets", () => {
  it("posts a panel that always has something to press", async () => {
    db.getTicketPanel.mockResolvedValue({
      id: 3, guildId: "g1", channelId: "c1", messageId: null, name: "Help", embed: "{}", categories: [],
    });
    expect(await run({ type: "ticketPanel.publish", id: 3 })).toMatchObject({ ok: true });
    expect(channel.send.mock.calls[0][0].components[0].components[0].data).toMatchObject({
      label: "Open a Ticket",
      custom_id: "ticket_3_",
    });
    expect(db.updateTicketPanelMessageId).toHaveBeenCalledWith(3, "m1");
  });

  it("closes the ticket, says so in the channel and then deletes it", async () => {
    vi.useFakeTimers();
    db.getTicketById.mockResolvedValue({ id: 9, guildId: "g1", channelId: "c1", userId: "u1", status: "open" });
    db.getTicketSettings.mockResolvedValue({ transcriptChannelId: null });
    expect(await run({ type: "ticket.close", id: 9, userId: "staff" })).toEqual({ ok: true });
    expect(db.closeTicket).toHaveBeenCalledWith(9, undefined, undefined);
    expect(JSON.stringify(channel.send.mock.calls[0][0])).toContain("<@staff>");
    expect(channel.delete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(channel.delete).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("still closes a ticket whose channel is already gone", async () => {
    db.getTicketById.mockResolvedValue({ id: 9, guildId: "g1", channelId: "gone", userId: "u1", status: "open" });
    expect(await run({ type: "ticket.close", id: 9, userId: "staff" })).toEqual({ ok: true });
    expect(db.closeTicket).toHaveBeenCalled();
  });

  it("refuses to close one twice", async () => {
    db.getTicketById.mockResolvedValue({ id: 9, guildId: "g1", channelId: "c1", status: "closed" });
    expect(await run({ type: "ticket.close", id: 9, userId: "staff" })).toEqual({ ok: false, reason: "notAllowedNow" });
  });
});

describe("scheduled test send", () => {
  it("fills in the server's variables and pings nobody", async () => {
    db.getScheduledMessageById.mockResolvedValue({
      channelId: "c1", message: { type: "text", content: "@everyone {server} has {membercount} members, {user}" },
    });
    expect(await run({ type: "scheduled.test", id: 2 })).toEqual({ ok: true, channelId: "c1" });
    expect(channel.send).toHaveBeenCalledWith({
      content: "@everyone Northwind has 1,234 members, {user}",
      allowedMentions: { parse: [] },
    });
  });

  it("fills an embed, leaving out an icon the server does not have", async () => {
    db.getScheduledMessageById.mockResolvedValue({
      channelId: "c1",
      message: { type: "embed", embed: { title: "{server}", thumbnail: "{server.icon}", footer: "{server.id}" } },
    });
    await run({ type: "scheduled.test", id: 2 });
    const { data } = channel.send.mock.calls[0][0].embeds[0];
    expect(data).toMatchObject({ title: "Northwind", footer: { text: "g1" } });
    expect(data.thumbnail).toBeUndefined();
  });

  it("reports an empty message instead of claiming it was sent", async () => {
    db.getScheduledMessageById.mockResolvedValue({ channelId: "c1", message: { type: "text", content: "" } });
    expect(await run({ type: "scheduled.test", id: 2 })).toEqual({ ok: false, reason: "nothingToSend" });
  });
});

describe("welcome test", () => {
  const config = { welcomeEnabled: true, welcomeChannelId: "c1", welcomeImageConfig: {} };

  it("sends the real message for the person testing", async () => {
    db.getWelcomeConfig.mockResolvedValue(config);
    guild.members.fetch.mockResolvedValue({ id: "me" });
    db.deliverWelcomeMessage.mockResolvedValue({ sent: 1 });
    expect(await run({ type: "welcome.test", userId: "me" })).toEqual({ ok: true, channelId: "c1" });
    expect(guild.members.fetch).toHaveBeenCalledWith("me");
  });

  it("reports a refusal, and a message with nothing in it", async () => {
    db.getWelcomeConfig.mockResolvedValue(config);
    db.deliverWelcomeMessage.mockResolvedValueOnce({ sent: 0, error: discordError(50001) });
    expect(await run({ type: "welcome.test", userId: "me" })).toEqual({ ok: false, reason: "cannotPost" });
    db.deliverWelcomeMessage.mockResolvedValueOnce({ sent: 0 });
    expect(await run({ type: "welcome.test", userId: "me" })).toEqual({ ok: false, reason: "nothingToSend" });
  });
});

describe("giveaways", () => {
  const giveaway = {
    id: 4, guildId: "g1", channelId: "c1", messageId: "m1", hostId: "h", prize: "@everyone Nitro", winners: 1,
    endsAt: new Date(0), ended: false, winnerIds: [], entrantIds: ["w1"], requiredRoleIds: [], createdAt: new Date(0),
  };

  it("ends it, updates the message and announces only the winners", async () => {
    db.getGiveaway.mockResolvedValue(giveaway);
    db.claimGiveawayEnd.mockResolvedValue({ ...giveaway, ended: true, winnerIds: ["w1"] });
    expect(await run({ type: "giveaway.end", id: 4 })).toEqual({ ok: true, warning: undefined });
    expect(db.claimGiveawayEnd).toHaveBeenCalledWith(4, ["w1"]);
    expect(message.edit).toHaveBeenCalledTimes(1);
    expect(channel.send.mock.calls[0][0].allowedMentions).toEqual({ parse: [], users: ["w1"] });
    expect(user.send).toHaveBeenCalledTimes(1);
  });

  it("does not announce twice when the timer got there first", async () => {
    db.getGiveaway.mockResolvedValue(giveaway);
    db.claimGiveawayEnd.mockResolvedValue(null);
    expect(await run({ type: "giveaway.end", id: 4 })).toEqual({ ok: false, reason: "notAllowedNow" });
    expect(channel.send).not.toHaveBeenCalled();
  });

  it("warns when the new winners could not be announced", async () => {
    const ended = { ...giveaway, ended: true, winnerIds: ["old"], entrantIds: ["old", "w2"] };
    db.getGiveaway.mockResolvedValue(ended);
    db.endGiveaway.mockResolvedValue({ ...ended, winnerIds: ["w2"] });
    channel.send.mockRejectedValue(discordError(50013));
    expect(await run({ type: "giveaway.reroll", id: 4 })).toEqual({ ok: true, warning: "cannotPost" });
    expect(db.endGiveaway).toHaveBeenCalledWith(4, ["w2"]);
  });
});

describe("suggestions", () => {
  const suggestion = {
    id: 7, guildId: "g1", userId: "author", messageId: "m1", content: "Add a channel",
    status: "approved", statusReason: "Good idea", createdAt: new Date(0),
  };
  const decide = () =>
    run({ type: "suggestion.setStatus", id: 7, status: "approved", userId: "staff", reason: "Good idea" });

  it("updates the posted suggestion and tells its author", async () => {
    db.updateSuggestionStatus.mockResolvedValue(suggestion);
    db.getSuggestionSettings.mockResolvedValue({ channelId: "c1", dmOnStatusChange: true, anonymousMode: false });
    expect(await decide()).toEqual({ ok: true, warning: undefined });
    const text = JSON.stringify(message.edit.mock.calls[0][0].embeds[0].toJSON());
    for (const part of ["Status: Approved", "Good idea", "Ada"]) expect(text).toContain(part);
    expect(JSON.stringify(user.send.mock.calls[0][0].embeds[0].toJSON())).toContain("Approved");
  });

  it("keeps the author hidden, and respects the DM setting", async () => {
    db.updateSuggestionStatus.mockResolvedValue({ ...suggestion, statusReason: null });
    db.getSuggestionSettings.mockResolvedValue({ channelId: "c1", dmOnStatusChange: false, anonymousMode: true });
    await decide();
    const text = JSON.stringify(message.edit.mock.calls[0][0].embeds[0].toJSON());
    expect(text).toContain("By Anonymous");
    expect(text).not.toContain("Ada");
    expect(user.send).not.toHaveBeenCalled();
  });

  it("saves the decision but warns when its message is gone", async () => {
    db.updateSuggestionStatus.mockResolvedValue(suggestion);
    db.getSuggestionSettings.mockResolvedValue({ channelId: "c1", dmOnStatusChange: false });
    channel.messages.fetch.mockRejectedValue(discordError(10008));
    expect(await decide()).toEqual({ ok: true, warning: "messageMissing" });
  });
});

describe("lifting a lockdown", () => {
  it("opens the channels and records who did it", async () => {
    db.isLockdownInForce.mockResolvedValue(true);
    db.liftLockdown.mockResolvedValue(12);
    expect(await run({ type: "lockdown.lift", userId: "staff" })).toEqual({ ok: true });
    expect(db.recordRaidEvent).toHaveBeenCalledWith(guild, "lockdown", {
      executorId: "staff",
      action: "lift",
      count: 12,
    });
  });

  it("leaves channels alone without a lockdown, and admits when none could be opened", async () => {
    db.isLockdownInForce.mockResolvedValue(false);
    expect(await run({ type: "lockdown.lift", userId: "staff" })).toEqual({ ok: false, reason: "notAllowedNow" });
    expect(db.liftLockdown).not.toHaveBeenCalled();

    db.isLockdownInForce.mockResolvedValue(true);
    db.liftLockdown.mockResolvedValue(0);
    expect(await run({ type: "lockdown.lift", userId: "staff" })).toEqual({ ok: false, reason: "cannotPost" });
    expect(db.recordRaidEvent).not.toHaveBeenCalled();
  });
});

it("refuses a server the bot is not in, and work it does not know", async () => {
  expect(await runBotTask(client as never, { guildId: "nope", type: "rolePanel.publish", id: 1 })).toEqual({
    ok: false,
    reason: "notFound",
  });
  expect(await run({ type: "server.delete" })).toEqual({ ok: false, reason: "failed" });
});
