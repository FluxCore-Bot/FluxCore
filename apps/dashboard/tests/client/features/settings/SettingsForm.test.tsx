// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";

vi.mock("react-i18next", () => {
  const t = (k: string) => k;
  return { useTranslation: () => ({ t }) };
});
vi.mock("@tanstack/react-router", () => ({
  useBlocker: () => ({ status: "idle" }), useParams: () => ({ guildId: "g1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { SettingsForm } from "../../../../src/client/features/settings/components/SettingsForm";
import { createQueryClient } from "../../../../src/client/shared/lib/queryClient";

const saved = { maxRules: 60, globalEnabled: false, logChannelId: "c1" };
const puts: unknown[] = [];

beforeEach(() => {
  puts.length = 0;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, init?: RequestInit) => {
      if (init?.method === "PUT") puts.push(JSON.parse(String(init.body)));
      if (path.endsWith("/channels")) {
        // Discord's list is the slow one, so it lands after the settings.
        await new Promise((resolve) => setTimeout(resolve, 60));
        return new Response(JSON.stringify([{ id: "c1", name: "server-log", type: 0, parentId: null, position: 0 }]));
      }
      return new Response(JSON.stringify(path.endsWith("/settings") ? saved : {}));
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SettingsForm", () => {
  it("keeps the saved log channel when the channel list arrives after the settings", async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <SettingsForm />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/server-log/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: "common:actions.save" }));
    await waitFor(() => expect(puts).toEqual([{ ...saved, globalEnabled: true }]));
  });
});
