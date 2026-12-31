/** Sidebar headings, in order. Overview stands alone above them. */
export const NAV_GROUPS = [
  { id: "moderation", i18nKey: "nav.moderation" },
  { id: "community", i18nKey: "navGroups.community" },
  { id: "automation", i18nKey: "nav.automation" },
  { id: "server", i18nKey: "navGroups.server" },
] as const;

export interface NavItem {
  path: string;
  /** i18n key under the "nav" namespace (e.g. "overview" -> t("nav.overview")) */
  i18nKey: string;
  icon: string;
  permission?: string;
  group?: (typeof NAV_GROUPS)[number]["id"];
  /**
   * Optional i18n key holding extra search terms for the command palette, so a
   * page can be found by a word that is not in its label — e.g. Automation is
   * findable by "rules". Unused by the sidebar.
   */
  keywordsI18nKey?: string;
}

export const navItems: NavItem[] = [
  { path: "/guild/$guildId/overview", i18nKey: "nav.overview", icon: "dashboard" },
  { path: "/guild/$guildId/moderation", i18nKey: "nav.moderation", icon: "shield", permission: "moderation.cases.view", keywordsI18nKey: "palette.keywords.moderation", group: "moderation" },
  { path: "/guild/$guildId/warnings", i18nKey: "nav.warnings", icon: "warning", permission: "moderation.warnings.view", group: "moderation" },
  { path: "/guild/$guildId/tickets", i18nKey: "nav.tickets", icon: "confirmation_number", permission: "tickets.list.view", group: "moderation" },
  { path: "/guild/$guildId/security", i18nKey: "nav.security", icon: "security", permission: "security.config.view", group: "moderation" },
  { path: "/guild/$guildId/logs", i18nKey: "nav.logs", icon: "description", permission: "logging.entries.view", group: "moderation" },
  { path: "/guild/$guildId/welcome", i18nKey: "nav.welcome", icon: "waving_hand", permission: "welcome.config.view", group: "community" },
  { path: "/guild/$guildId/roles", i18nKey: "nav.rolePanels", icon: "badge", permission: "roles.panels.view", group: "community" },
  { path: "/guild/$guildId/leveling", i18nKey: "nav.leveling", icon: "trending_up", permission: "leveling.leaderboard.view", group: "community" },
  { path: "/guild/$guildId/suggestions", i18nKey: "nav.suggestions", icon: "lightbulb", permission: "suggestions.list.view", group: "community" },
  { path: "/guild/$guildId/giveaways", i18nKey: "nav.giveaways", icon: "celebration", permission: "giveaways.list.view", group: "community" },
  { path: "/guild/$guildId/starboard", i18nKey: "nav.starboard", icon: "star", permission: "starboard.entries.view", group: "community" },
  { path: "/guild/$guildId/tempvoice", i18nKey: "nav.tempvoice", icon: "settings_voice", permission: "tempvoice.config.view", group: "community" },
  { path: "/guild/$guildId/rules", i18nKey: "nav.automation", icon: "bolt", permission: "actions.rules.view", keywordsI18nKey: "palette.keywords.automation", group: "automation" },
  { path: "/guild/$guildId/commands", i18nKey: "nav.commands", icon: "terminal", permission: "commands.list.view", group: "automation" },
  { path: "/guild/$guildId/scheduled", i18nKey: "nav.scheduled", icon: "schedule", permission: "scheduled.messages.view", group: "automation" },
  { path: "/guild/$guildId/permissions", i18nKey: "nav.permissions", icon: "admin_panel_settings", permission: "dashboard.roles.view", group: "server" },
  { path: "/guild/$guildId/settings", i18nKey: "nav.settings", icon: "tune", permission: "dashboard.settings.manage", group: "server" },
];
