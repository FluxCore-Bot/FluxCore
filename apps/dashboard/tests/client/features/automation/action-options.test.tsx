// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { isValidElement, type ReactElement } from "react";
import { buildActionTypeOptions } from "../../../../src/client/features/automation/lib/action-options";

const actionTypes = {
  sendMessage: { label: "Send Message", description: "Send a message to a channel" },
  mysteryAction: { label: "Mystery", description: "Unknown action" },
};

const labels = {
  actionLabel: (type: string) => `label of ${type}`,
  actionDescription: (type: string) => `description of ${type}`,
};

describe("buildActionTypeOptions", () => {
  it("shows the translated name, and finds actions by their translated description", () => {
    const opts = buildActionTypeOptions(actionTypes, labels);
    expect(opts).toHaveLength(2);
    expect(opts[0]).toMatchObject({
      value: "sendMessage",
      label: "label of sendMessage",
      keywords: "description of sendMessage",
    });
  });

  it("uses ACTION_ICONS for known types and falls back to 'bolt' for unknown", () => {
    const opts = buildActionTypeOptions(actionTypes, labels);
    const send = opts.find((o) => o.value === "sendMessage")!;
    const mystery = opts.find((o) => o.value === "mysteryAction")!;
    expect(isValidElement(send.icon)).toBe(true);
    expect((send.icon as ReactElement<{ name: string }>).props.name).toBe("chat");
    expect((mystery.icon as ReactElement<{ name: string }>).props.name).toBe("bolt");
  });
});
