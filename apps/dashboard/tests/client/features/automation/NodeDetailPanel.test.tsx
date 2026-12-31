// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NodeDetailPanel } from "../../../../src/client/features/automation/workflow/NodeDetailPanel";
import type { Constants, RuleStep } from "../../../../src/client/shared/lib/schemas";

// Stable passthrough translator — see the note in WorkflowEditor.test.tsx for
// why identity stability matters in this tree.
function translate(key: string, opts?: Record<string, unknown>): string {
  return opts ? `${key}:${JSON.stringify(opts)}` : key;
}
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: translate, i18n: { dir: () => "ltr" } }),
}));

vi.mock("../../../../src/client/shared/hooks/useChannels", () => ({
  useChannels: () => ({ data: [{ id: "c1", name: "general", type: 0 }] }),
}));
vi.mock("../../../../src/client/shared/hooks/useMembers", () => ({
  useMembersByIds: () => ({ data: [{ id: "u1", username: "ada", displayName: "Ada", avatar: null }] }),
  useMemberSearch: () => ({ data: [], isError: false, isFetching: false }),
}));
vi.mock("../../../../src/client/shared/hooks/useRoles", () => ({
  useRoles: () => ({ data: [{ id: "r1", name: "Members" }] }),
}));

// usePreviewContext reads these two react-query hooks. `{user}` carries a
// realKey, so the preview resolves it from buildRealData rather than the
// descriptor's sample — with no session that yields "@User".
vi.mock("../../../../src/client/shared/hooks/useAuth", () => ({
  useAuth: () => ({ data: undefined }),
}));
vi.mock("../../../../src/client/shared/hooks/useGuilds", () => ({
  useGuilds: () => ({ data: [] }),
}));

// Radix ScrollArea measures with ResizeObserver, absent in jsdom.
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

/**
 * memberJoin carries no message tokens; messageCreated does. The gap between
 * the two is what every assertion below turns on.
 */
const constants: Constants = {
  eventTypes: {
    memberJoin: { label: "Member Join", description: "" },
    messageCreated: { label: "Message Sent", description: "" },
  },
  actionTypes: { sendMessage: { label: "Send Message", description: "" } },
  maxActionsPerRule: 5,
  actionTypeFields: {
    sendMessage: [
      { key: "channelId", label: "Channel", type: "channel", required: true },
      { key: "message", label: "Message", type: "textarea", required: true },
    ],
  },
  eventTypeVariables: {
    memberJoin: ["{user}", "{guild}"],
    messageCreated: ["{user}", "{guild}", "{message.content}"],
  },
  templateVariables: {
    "{user}": "User mention",
    "{guild}": "Server name",
    "{message.content}": "Message content",
    "{ban.reason}": "Ban reason",
  },
};

const noop = () => {};

async function openVariablesTab() {
  await userEvent.click(await screen.findByRole("tab", { name: /panel\.variables/ }));
}

describe("NodeDetailPanel — action variables are scoped to the trigger", () => {
  it("lists only the trigger's variables in a linear action's Variables tab", async () => {
    render(
      <NodeDetailPanel
        type="action"
        index={0}
        action={{ type: "sendMessage" }}
        constants={constants}
        guildId="g1"
        eventType="memberJoin"
        totalActions={1}
        onActionChange={noop}
        onActionRemove={noop}
        onActionMove={noop}
        canRemove={false}
        onClose={noop}
      />,
    );

    await openVariablesTab();

    expect(screen.getByText("{user}")).toBeInTheDocument();
    expect(screen.getByText("{guild}")).toBeInTheDocument();
    // memberJoin has no message and no ban context — offering these tokens
    // tells the user to write a template the bot will render as "Unknown".
    expect(screen.queryByText("{message.content}")).not.toBeInTheDocument();
    expect(screen.queryByText("{ban.reason}")).not.toBeInTheDocument();
  });

  it("widens the list when the trigger provides more", async () => {
    render(
      <NodeDetailPanel
        type="action"
        index={0}
        action={{ type: "sendMessage" }}
        constants={constants}
        guildId="g1"
        eventType="messageCreated"
        totalActions={1}
        onActionChange={noop}
        onActionRemove={noop}
        onActionMove={noop}
        canRemove={false}
        onClose={noop}
      />,
    );

    await openVariablesTab();

    expect(screen.getByText("{message.content}")).toBeInTheDocument();
    expect(screen.queryByText("{ban.reason}")).not.toBeInTheDocument();
  });
});

describe("NodeDetailPanel — changing action type keeps what still applies", () => {
  const shared: Constants = {
    ...constants,
    actionTypes: {
      ...constants.actionTypes,
      sendDM: { label: "Send DM", description: "" },
      addRole: { label: "Add Role", description: "" },
    },
    actionTypeFields: {
      ...constants.actionTypeFields,
      // Both carry `message`; only sendMessage carries `channelId`.
      sendDM: [{ key: "message", label: "Message", type: "textarea", required: true }],
      addRole: [{ key: "roleId", label: "Role", type: "role", required: true }],
    },
  };

  function renderAction(onActionChange: (i: number, a: unknown) => void) {
    render(
      <NodeDetailPanel
        type="action"
        index={0}
        action={{ type: "sendMessage", channelId: "c1", message: "a long welcome" }}
        constants={shared}
        guildId="g1"
        eventType="memberJoin"
        totalActions={1}
        onActionChange={onActionChange}
        onActionRemove={noop}
        onActionMove={noop}
        canRemove={false}
        onClose={noop}
      />,
    );
  }

  async function switchTo(label: string) {
    // SearchableSelect's trigger is a plain <button id>, named by the <Label
    // htmlFor> this change added — it had no accessible name at all before.
    await userEvent.click(await screen.findByRole("button", { name: /panel\.actionType/i }));
    await userEvent.click(await screen.findByText(new RegExp(label)));
  }

  // Composing a 400-character welcome message under Send Message, realising it
  // should be a DM, and switching type erased the message instantly — with no
  // warning, no undo, and the draft autosave immediately persisting the empty
  // action.
  it("carries a field the new type also declares", async () => {
    const onActionChange = vi.fn();
    renderAction(onActionChange);

    await switchTo("actionTypes.sendDM.label");

    expect(onActionChange).toHaveBeenCalledWith(0, expect.objectContaining({
      type: "sendDM",
      message: "a long welcome",
    }));
  });

  it("drops a field the new type does not declare", async () => {
    const onActionChange = vi.fn();
    renderAction(onActionChange);

    await switchTo("actionTypes.sendDM.label");

    expect(onActionChange.mock.calls[0][1]).not.toHaveProperty("channelId");
  });

  it("keeps nothing when the new type shares no fields", async () => {
    const onActionChange = vi.fn();
    renderAction(onActionChange);

    await switchTo("actionTypes.addRole.label");

    expect(onActionChange).toHaveBeenCalledWith(0, { type: "addRole" });
  });
});

describe("NodeDetailPanel — step-mode actions keep variables and preview", () => {
  const steps: RuleStep[] = [
    {
      id: "step_0",
      type: "action",
      action: { type: "sendMessage", channelId: "c1", message: "hi {user}" },
      next: null,
    },
  ];

  function renderStep() {
    return render(
      <NodeDetailPanel
        type="step"
        stepId="step_0"
        steps={steps}
        constants={constants}
        guildId="g1"
        eventType="memberJoin"
        onStepChange={noop}
        onStepRemove={noop}
        onClose={noop}
      />,
    );
  }

  // Adding a single condition or delay converts the whole rule to step mode.
  // Before this, that silently stripped the variable reference and the message
  // preview from every action in the rule.
  it("offers a Variables tab scoped to the trigger", async () => {
    renderStep();

    await openVariablesTab();

    expect(screen.getByText("{user}")).toBeInTheDocument();
    expect(screen.queryByText("{message.content}")).not.toBeInTheDocument();
  });

  it("renders the Discord message preview for a sendMessage step", () => {
    renderStep();

    expect(screen.getByText("hi @User")).toBeInTheDocument();
  });
});

describe("NodeDetailPanel — a condition's value is picked by name", () => {
  const open = (condition: Extract<RuleStep, { type: "condition" }>["condition"]) => {
    const onStepChange = vi.fn();
    render(
      <NodeDetailPanel
        type="step"
        stepId="s1"
        steps={[{ id: "s1", type: "condition", condition, thenNext: null, elseNext: null }]}
        constants={constants}
        guildId="g1"
        eventType="memberJoin"
        onStepChange={onStepChange}
        onStepRemove={noop}
        onClose={noop}
      />,
    );
    return onStepChange;
  };

  it.each([
    ["the channel", { field: "channelId", operator: "equals", value: "c1" }, "general"],
    // The role operators ignore the field, which starts out as the channel.
    ["the role", { field: "channelId", operator: "hasRole", value: "r1" }, "Members"],
    ["the member", { field: "userId", operator: "equals", value: "u1" }, "Ada"],
  ] as const)("shows %s", (_what, condition, name) => {
    open(condition);
    expect(screen.queryByRole("textbox", { name: "panel.value" })).not.toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(name)).length).toBeGreaterThan(0);
  });

  it("keeps a text box where text is compared", () => {
    open({ field: "messageContent", operator: "contains", value: "hello" });
    expect(screen.getByLabelText("panel.value")).toHaveValue("hello");
  });

  it("forgets a channel when the condition becomes about a role", async () => {
    const onStepChange = open({ field: "channelId", operator: "equals", value: "c1" });
    await userEvent.click(screen.getByLabelText("panel.operator"));
    await userEvent.click(await screen.findByText("conditionOperators.hasRole"));
    expect(onStepChange).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({ condition: { field: "channelId", operator: "hasRole", value: "" } }),
    );
  });
});
