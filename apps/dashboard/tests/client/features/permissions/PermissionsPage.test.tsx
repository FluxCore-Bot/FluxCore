// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => {
  const t = (k: string) => k;
  return { useTranslation: () => ({ t }), Trans: () => null };
});
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ guildId: "g1" }),
  useBlocker: () => ({ status: "idle" }),
}));

import { createQueryClient } from "../../../../src/client/shared/lib/queryClient";
import { TooltipProvider } from "../../../../src/client/shared/ui/tooltip";
import { buildPermissionRegistry } from "../../../../src/server/shared/permissionRegistry";
import { scanDeclaredPermissionKeys } from "../../../helpers/declaredKeys";
import { PermissionsPage } from "../../../../src/client/routes/guild/$guildId/permissions";

const REGISTRY = buildPermissionRegistry(scanDeclaredPermissionKeys());
const ALL = REGISTRY.flatMap((m) => m.permissions.map((p) => p.key));
const VIEW = ALL.filter((key) => key.split(".").length === 3 && key.endsWith(".view"));
let grants: string[];
let enabled: boolean;
const writes: { url: string; body: { permissions?: string[]; requirePermissions?: boolean } }[] = [];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
beforeEach(() => {
  writes.length = 0;
  enabled = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      writes.push({ url, body: JSON.parse(String(init.body)) });
      return new Response("{}");
    }
    if (url.endsWith("/permission-registry")) return new Response(JSON.stringify(REGISTRY));
    if (url.endsWith("/members")) return new Response("[]");
    const body = url.endsWith("/my-permissions")
      ? { permissions: ["*"], effectivePermissions: [], roles: [], isOwner: true, requirePermissions: enabled }
      : [
          {
            id: "r1", guildId: "g1", name: "Role", color: null, position: 0, isDefault: false, permissions: grants,
            createdAt: "2026-12-30T10:00:00.000Z", updatedAt: "2026-12-30T10:00:00.000Z", memberCount: 0,
          },
        ];
    return new Response(JSON.stringify(body));
  });
});

async function open(permissions: string[]) {
  grants = permissions;
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <PermissionsPage />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  // One box per permission, named "Role — <label>".
  return screen.findAllByRole("checkbox", { name: /^Role \u2014/ });
}
const save = async () => {
  fireEvent.click(screen.getByRole("button", { name: "common:actions.save" }));
  await waitFor(() => expect(writes).toHaveLength(1));
  return new Set(writes[0].body.permissions);
};

describe("the role editor", () => {
  it.each([
    ["Full Admin", ["*"], ALL.length],
    ["Viewer", ["*.*.view"], VIEW.length],
    ["a whole module", ["moderation.*"], ALL.filter((k) => k.startsWith("moderation.")).length],
  ])("ticks everything %s grants", async (_name, permissions, count) => {
    const boxes = await open(permissions);
    expect(boxes.filter((box) => box.getAttribute("data-state") === "checked")).toHaveLength(count);
  });

  it("takes one permission away from a role that has them all", async () => {
    const boxes = await open(["*"]);
    fireEvent.click(boxes[0]);
    const saved = await save();
    expect(saved.size).toBe(ALL.length - 1);
    expect(saved.has("*")).toBe(false);
  });

  it("has nothing to save once a box is ticked and unticked again", async () => {
    const boxes = await open(["tickets.list.view", "moderation.cases.view"]);
    const box = boxes.find((one) => one.getAttribute("data-state") === "checked");
    if (!box) throw new Error("nothing is ticked");
    fireEvent.click(box);
    expect(screen.getByRole("button", { name: "common:actions.save" })).toBeInTheDocument();
    fireEvent.click(box);
    expect(screen.queryByRole("button", { name: "common:actions.save" })).not.toBeInTheDocument();
  });

  it("shows that a module is only partly granted", async () => {
    await open(["moderation.cases.view"]);
    const box = screen.getByRole("checkbox", {
      name: "permissions:permissionCategories.moderation \u2014 roleEditor.allBadge",
    });
    expect(box).toHaveAttribute("aria-checked", "mixed");
  });

  it("clears a module without touching the others", async () => {
    await open(["*"]);
    const module = REGISTRY[1];
    fireEvent.click(screen.getByRole("checkbox", { name: `${module.labelKey} \u2014 roleEditor.allBadge` }));
    expect([...(await save())].sort()).toEqual(ALL.filter((k) => !k.startsWith(`${module.key}.`)).sort());
  });
});

describe("the permission system switch", () => {
  it("explains who loses access before it is turned on", async () => {
    await open(["*"]);
    fireEvent.click(screen.getByRole("switch", { name: "permissionSystem.title" }));
    const dialog = screen.getByRole("dialog", { name: "permissionSystem.enableTitle" });
    expect(dialog).toHaveTextContent("permissionSystem.enableDesc");
    expect(writes).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "actions.confirm" }));
    await waitFor(() => expect(writes[0]?.body).toEqual({ requirePermissions: true }));
  });

  it("turns off without a question, since that only gives access back", async () => {
    enabled = true;
    await open(["*"]);
    fireEvent.click(screen.getByRole("switch", { name: "permissionSystem.title" }));
    await waitFor(() => expect(writes[0]?.body).toEqual({ requirePermissions: false }));
  });
});
