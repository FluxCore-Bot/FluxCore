import type { TFunction } from "i18next";
import type { RuleDraft } from "../workflow/WorkflowEditor";

export interface RuleTemplate {
  icon: string;
  labelKey: string;
  descriptionKey: string;
  /** Builds the draft with translated, user-facing default name/message values. */
  buildDraft: (t: TFunction) => RuleDraft;
}

export const RULE_TEMPLATES: RuleTemplate[] = [
  {
    icon: "waving_hand",
    labelKey: "templates.welcomeMessage",
    descriptionKey: "templates.welcomeMessageDesc",
    buildDraft: (t) => ({
      name: t("templates.welcomeMessageName"),
      eventType: "memberJoin",
      actions: [{ type: "sendMessage", message: t("templates.welcomeMessageDefault") }],
      conditions: {},
      priority: 0,
      enabled: true,
    }),
  },
  {
    icon: "shield_person",
    labelKey: "templates.autoRole",
    descriptionKey: "templates.autoRoleDesc",
    buildDraft: (t) => ({
      name: t("templates.autoRoleName"),
      eventType: "memberJoin",
      actions: [{ type: "addRole" }],
      conditions: {},
      priority: 0,
      enabled: true,
    }),
  },
  {
    icon: "delete_sweep",
    labelKey: "templates.logDeleted",
    descriptionKey: "templates.logDeletedDesc",
    buildDraft: (t) => ({
      name: t("templates.logDeletedName"),
      eventType: "messageDeleted",
      actions: [{ type: "logToChannel" }],
      conditions: {},
      priority: 0,
      enabled: true,
    }),
  },
  {
    icon: "rocket_launch",
    labelKey: "templates.boostThankYou",
    descriptionKey: "templates.boostThankYouDesc",
    buildDraft: (t) => ({
      name: t("templates.boostThankYouName"),
      eventType: "boostStart",
      actions: [{ type: "sendDM", message: t("templates.boostThankYouDefault") }],
      conditions: {},
      priority: 0,
      enabled: true,
    }),
  },
  {
    icon: "gavel",
    labelKey: "templates.banLogger",
    descriptionKey: "templates.banLoggerDesc",
    buildDraft: (t) => ({
      name: t("templates.banLoggerName"),
      eventType: "memberBanned",
      actions: [{ type: "logToChannel" }],
      conditions: {},
      priority: 0,
      enabled: true,
    }),
  },
  {
    icon: "forum",
    labelKey: "templates.autoThread",
    descriptionKey: "templates.autoThreadDesc",
    buildDraft: (t) => ({
      name: t("templates.autoThreadName"),
      eventType: "messageCreated",
      actions: [{ type: "createThread", threadName: t("templates.autoThreadDefault") }],
      conditions: {},
      priority: 0,
      enabled: true,
    }),
  },
];
