// @vitest-environment jsdom
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => {
  const t = (k: string, o?: { name?: string }) => (o?.name ? `${k}:${o.name}` : k);
  return { useTranslation: () => ({ t, i18n: { language: "en", dir: () => "ltr" } }) };
});
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  useBlocker: () => ({ status: "idle" }),
}));

import { createQueryClient } from "../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../src/client/shared/ui/tooltip";
import { RulesPage } from "../../../src/client/routes/guild/$guildId/rules";

const rule = (id: number, name: string) => ({
  id, guildId: "g1", name, enabled: true, eventType: "memberJoin", actions: [{ type: "addRole", roleId: "r1" }],
  conditions: {}, priority: 0, createdBy: "u1", lastFired: null, createdAt: "2026-12-30T10:00:00.000Z",
});
let rules: ReturnType<typeof rule>[];
let permissions: string[];
const writes: { url: string; body: unknown }[] = [];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
beforeEach(() => {
  rules = [rule(1, "Greet"), rule(2, "Goodbye")];
  permissions = ["*"];
  writes.length = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method && init.method !== "GET") {
      writes.push({ url, body: JSON.parse(String(init.body)) });
      return new Response("{}");
    }
    if (url.endsWith("/my-permissions")) {
      return new Response(
        JSON.stringify({ permissions, effectivePermissions: [], roles: [], isOwner: false, requirePermissions: true }),
      );
    }
    if (url.endsWith("/actions/rules")) return new Response(JSON.stringify(rules));
    return new Response("{}", { status: 500 });
  });
});

const open = () =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <RulesPage />
      </TooltipProvider>
    </QueryClientProvider>,
  );

it("does not delete a ticked rule that a search has hidden", async () => {
  open();
  fireEvent.click(await screen.findByRole("checkbox", { name: "ruleList.selectRule:Greet" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "ruleList.selectRule:Goodbye" }));
  fireEvent.change(screen.getByLabelText("filter.searchPlaceholder"), { target: { value: "good" } });
  fireEvent.click(screen.getByRole("button", { name: "bulk.delete" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "bulkDeleteDialog.confirm" }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].body).toEqual({ ruleIds: [2], action: "delete" });
});

it("offers staff who may only look nothing that would be refused", async () => {
  permissions = ["actions.rules.view"];
  open();
  expect(await screen.findByRole("switch", { name: "ruleList.disableRuleNamed:Greet" })).toBeDisabled();
  for (const name of ["createRule", "templates.browse", /delete/, /duplicate/]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

it("starts an empty server with templates, and shows no filters for nothing", async () => {
  rules = [];
  open();
  expect(await screen.findByRole("button", { name: /templates\.autoRole/ })).toBeInTheDocument();
  expect(screen.queryByLabelText("filter.searchPlaceholder")).not.toBeInTheDocument();
});
