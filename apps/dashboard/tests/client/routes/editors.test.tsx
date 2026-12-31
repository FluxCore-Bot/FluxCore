// @vitest-environment jsdom
import type { ComponentType } from "react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => {
  const t = (k: string) => k.replace(/^common:/, "");
  return { useTranslation: () => ({ t, i18n: { language: "en" } }) };
});
const blocking = vi.hoisted(() => ({ dirty: false }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  useBlocker: ({ enableBeforeUnload }: { enableBeforeUnload: boolean }) => {
    blocking.dirty = enableBeforeUnload;
    return { status: "idle" };
  },
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { createQueryClient } from "../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../src/client/shared/ui/tooltip";
import { CommandsPage } from "../../../src/client/routes/guild/$guildId/commands";
import { GiveawaysPage } from "../../../src/client/routes/guild/$guildId/giveaways";
import { RolesPage } from "../../../src/client/routes/guild/$guildId/roles";
import { ScheduledMessagesPage } from "../../../src/client/routes/guild/$guildId/scheduled";
import { SecurityPage } from "../../../src/client/routes/guild/$guildId/security";

const at = "2026-12-30T10:00:00.000Z";
const panel = {
  id: 5, guildId: "g1", channelId: "c1", messageId: "m1", name: "Colours", type: "button", mode: "toggle",
  embed: "{}", roles: [{ roleId: "r1", label: "", style: 2 }], maxRoles: null, minRoles: null, createdBy: "u",
  createdAt: at, updatedAt: at,
};
const scheduled = {
  id: 2, guildId: "g1", channelId: "c1", name: "Daily", message: { type: "text", content: "" }, cronExpr: "0 9 * * *",
  timezone: "UTC", enabled: true, lastRunAt: null, nextRunAt: null, createdBy: "u", createdAt: at,
};
const command = {
  id: 3, guildId: "g1", name: "rules", triggerType: "command", actions: [], enabled: true, cooldown: 5,
  response: { type: "embed", embed: { title: "Rules", image: "https://example.com/a.png", thumbnail: "https://example.com/b.png" } },
  allowedRoles: [], allowedChannels: [], deletesTrigger: false, dmResponse: false, createdBy: "u", createdAt: at,
};
const everything = { permissions: ["*"], effectivePermissions: [], roles: [], isOwner: true, requirePermissions: false };
const replies: Record<string, unknown> = {
  "custom-commands": [command],
  giveaways: { giveaways: [], total: 0 },
  channels: [{ id: "c1", name: "general", type: 0 }],
  roles: [{ id: "r1", name: "Regular", color: "#fff" }],
  "role-panels": [panel],
  "scheduled-messages": { messages: [scheduled], total: 1 },
  "preview-cron": { nextRuns: [at] },
  "raid-events": { events: [], total: 0 },
  "my-permissions": everything,
  "antiraid-config": {
    guildId: "g1", enabled: false, joinThreshold: 10, joinWindow: 10, joinAction: "kick", accountAgeMinDays: 0,
    accountAgeAction: "kick", antiNukeEnabled: false, antiNukeThreshold: 3, lockdownOnRaid: false,
    whitelistedRoleIds: [], logChannelId: null, lockdownActive: false,
  },
};
const writes: { url: string; body: unknown }[] = [];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  writes.length = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method && init.method !== "GET") {
      writes.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(panel));
    }
    return new Response(JSON.stringify(replies[url.split("?")[0].split("/").pop() ?? ""] ?? {}));
  });
});

const open = (Page: ComponentType) =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <Page />
      </TooltipProvider>
    </QueryClientProvider>,
  );

it("names a role entry after its role instead of dropping it", async () => {
  open(RolesPage);
  fireEvent.click(await screen.findByRole("button", { name: /edit/i }));
  const dialog = await screen.findByRole("dialog");
  await waitFor(() => expect(within(dialog).getAllByText(/Regular/).length).toBeGreaterThan(0));
  fireEvent.click(within(dialog).getByRole("button", { name: /update/i }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].body).toMatchObject({ roles: [{ roleId: "r1", label: "Regular" }] });
});

it("says which role is missing instead of dropping the entry", async () => {
  open(RolesPage);
  fireEvent.click(await screen.findByRole("button", { name: /edit/i }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: /addRole/i }));
  fireEvent.change(within(dialog).getAllByLabelText("entry.label")[1], { target: { value: "Blue" } });
  expect(blocking.dirty).toBe(true);
  fireEvent.click(within(dialog).getByRole("button", { name: /update/i }));
  expect(toast.error).toHaveBeenCalledWith("toast.roleRequired");
  expect(writes).toEqual([]);

  // And closing asks first, because there is something to lose.
  fireEvent.click(within(dialog).getByRole("button", { name: "actions.cancel" }));
  expect(await screen.findByRole("dialog", { name: "rules:editor.discardChangesTitle" })).toBeInTheDocument();
});

it("does not save a scheduled message with nothing in it", async () => {
  open(ScheduledMessagesPage);
  fireEvent.click(await screen.findByRole("button", { name: "actions.edit: Daily" }));
  const dialog = await screen.findByRole("dialog");
  expect(blocking.dirty).toBe(false);
  fireEvent.click(within(dialog).getByRole("button", { name: "actions.save" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("errors:validation.emptyMessage"));
  expect(writes).toEqual([]);
});

it("knows whether security settings have unsaved edits", async () => {
  open(SecurityPage);
  const master = await screen.findByRole("switch", { name: "antiRaid.title" });
  await waitFor(() => expect(blocking.dirty).toBe(false));
  fireEvent.click(master);
  expect(blocking.dirty).toBe(true);
  fireEvent.click(master);
  expect(blocking.dirty).toBe(false);
});

it("keeps the parts of a command's embed that were not touched", async () => {
  open(CommandsPage);
  fireEvent.click(await screen.findByRole("button", { name: "actions.edit: !rules" }));
  const editor = await screen.findByRole("dialog", { name: "dialog.editCommand" });
  fireEvent.change(within(editor).getByLabelText("embed.title"), { target: { value: "House rules" } });
  fireEvent.click(within(editor).getByRole("button", { name: "actions.update" }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].body).toMatchObject({
    response: { type: "embed", embed: { ...command.response.embed, title: "House rules" } },
  });
});

it("lets staff who may only view a command open it, but not change it", async () => {
  replies["my-permissions"] = { ...everything, isOwner: false, permissions: ["commands.list.view"] };
  open(CommandsPage);
  fireEvent.click(await screen.findByRole("button", { name: "actions.edit: !rules" }));
  const editor = await screen.findByRole("dialog", { name: "dialog.editCommand" });
  expect(within(editor).getByLabelText("form.commandName")).toBeDisabled();
  expect(within(editor).queryByRole("button", { name: "actions.update" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "dialog.createCommand" })).not.toBeInTheDocument();
  replies["my-permissions"] = everything;
});

it("says what a new giveaway is missing, field by field", async () => {
  open(GiveawaysPage);
  fireEvent.click(await screen.findByRole("button", { name: "actions.create" }));
  const editor = await screen.findByRole("dialog", { name: "actions.create" });
  fireEvent.change(within(editor).getByLabelText("form.winnersCount"), { target: { value: "50" } });
  fireEvent.click(within(editor).getByRole("button", { name: "actions.create" }));
  expect(within(editor).getAllByText("form.fieldRequired")).toHaveLength(2);
  expect(within(editor).getByText("form.numberRange")).toBeInTheDocument();
  expect(writes).toEqual([]);
});

it("shows a role panel as members will see it, while it is edited", async () => {
  open(RolesPage);
  fireEvent.click(await screen.findByRole("button", { name: /edit/i }));
  const editor = await screen.findByRole("dialog");
  fireEvent.change(within(editor).getByLabelText("form.embedTitle"), { target: { value: "Pick a colour" } });
  expect(within(editor).getByText("Pick a colour")).toBeInTheDocument();
});

it("asks for a cron expression only when no ready-made schedule fits", async () => {
  open(ScheduledMessagesPage);
  fireEvent.click(await screen.findByRole("button", { name: "actions.newMessage" }));
  const editor = await screen.findByRole("dialog");
  expect(within(editor).queryByLabelText("form.cronExpression")).not.toBeInTheDocument();
  fireEvent.click(within(editor).getByRole("button", { name: "actions.cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("does not save a picture Discord would refuse", async () => {
  open(CommandsPage);
  fireEvent.click(await screen.findByRole("button", { name: "actions.edit: !rules" }));
  const editor = await screen.findByRole("dialog", { name: "dialog.editCommand" });
  const image = within(editor).getByLabelText("embed.image");
  fireEvent.change(image, { target: { value: "rules.png" } });
  expect(image).toHaveAttribute("aria-invalid", "true");
  fireEvent.click(within(editor).getByRole("button", { name: "actions.update" }));
  expect(toast.error).toHaveBeenCalledWith("errors:validation.invalidFormat");
  expect(writes).toEqual([]);
});
