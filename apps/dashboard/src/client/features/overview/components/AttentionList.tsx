import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { Alert } from "../../../shared/ui/alert";
import type { Overview } from "../hooks/useOverview";

const ITEMS = [
  { key: "openTickets", icon: "confirmation_number", to: "/guild/$guildId/tickets" },
  { key: "pendingSuggestions", icon: "lightbulb", to: "/guild/$guildId/suggestions" },
  { key: "recentCases", icon: "shield", to: "/guild/$guildId/moderation" },
  { key: "recentWarnings", icon: "warning", to: "/guild/$guildId/warnings" },
  { key: "securityEvents", icon: "security", to: "/guild/$guildId/security" },
  { key: "failedRules", icon: "bolt", to: "/guild/$guildId/logs" },
] as const;

/** What staff may need to act on, each leading to where they can. */
export function AttentionList({ guildId, overview }: { guildId: string; overview: Overview }) {
  const { t } = useTranslation(["overview", "security"]);
  const items = ITEMS.filter(({ key }) => overview[key] !== null);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="attention-title" className="space-y-4">
      <h2 id="attention-title" className="font-label text-lg font-semibold">
        {t("attention.title")}
      </h2>
      {overview.lockdownActive && (
        <Alert variant="destructive" className="p-4">
          <Link to="/guild/$guildId/security" params={{ guildId }} className="font-medium text-inherit underline">
            {t("security:lockdown.active")}
          </Link>
        </Alert>
      )}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ key, icon, to }) => {
          const count = overview[key] ?? 0;
          return (
            <li key={key}>
              <Link
                to={to}
                params={{ guildId }}
                className="flex min-h-16 items-center gap-4 rounded-md border border-border bg-surface-low p-4 text-text transition-colors hover:border-accent/40 hover:bg-surface-high hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon name={icon} size={20} className={count > 0 ? "text-accent" : "text-text-muted"} />
                <span className="min-w-0 flex-1 text-sm">{t(`attention.${key}`)}</span>
                <span className={`font-mono text-2xl font-bold ${count > 0 ? "" : "text-text-muted"}`}>{count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
