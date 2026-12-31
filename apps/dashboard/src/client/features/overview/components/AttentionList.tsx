import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { formatNumber } from "../../../shared/lib/format";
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
    <section aria-labelledby="attention-title" className="space-y-3">
      <h2 id="attention-title" className="text-base font-semibold">
        {t("attention.title")}
      </h2>
      {overview.lockdownActive && (
        <Alert variant="destructive" className="p-4">
          <Link to="/guild/$guildId/security" params={{ guildId }} className="font-medium text-inherit underline">
            {t("security:lockdown.active")}
          </Link>
        </Alert>
      )}
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2">
        {items.map(({ key, icon, to }) => {
          const count = overview[key] ?? 0;
          return (
            <li key={key}>
              <Link
                to={to}
                params={{ guildId }}
                className="flex h-full flex-col gap-1 rounded-lg bg-surface-low p-4 text-text transition-colors glass-edge hover:bg-surface-high hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex items-center justify-between">
                  <span className={`text-2xl font-semibold tabular-nums ${count > 0 ? "" : "text-text-muted"}`}>
                    {formatNumber(count)}
                  </span>
                  <Icon name={icon} size={18} className={count > 0 ? "text-accent" : "text-text-muted"} />
                </span>
                <span className="text-sm text-text-muted">{t(`attention.${key}`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
