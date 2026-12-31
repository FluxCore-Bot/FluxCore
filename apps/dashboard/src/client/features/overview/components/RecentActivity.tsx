import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { useConstants } from "../../../shared/hooks/useConstants";
import { formatDateTime, formatTimeAgo } from "../../../shared/lib/format";
import type { AnalyticsResponse } from "../../../shared/lib/schemas";
import { Hint } from "../../../shared/ui/hint";
import { useAutomationLabels } from "../../automation/lib/labels";

interface RecentActivityProps {
  guildId: string;
  data: AnalyticsResponse["recentActivity"];
}

/** The last things rules did, and why the failed ones failed. */
export function RecentActivity({ guildId, data }: RecentActivityProps) {
  const { t } = useTranslation("overview");
  const { data: constants } = useConstants();
  const labels = useAutomationLabels(constants);

  return (
    <section aria-labelledby="activity-title" className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h3 id="activity-title" className="text-sm font-semibold">
          {t("recentActivity.title")}
        </h3>
        <Link to="/guild/$guildId/logs" params={{ guildId }} className="text-sm text-accent hover:underline">
          {t("recentActivity.viewAllLogs")}
        </Link>
      </div>
      {data.length === 0 ? (
        <p className="rounded-lg bg-surface-low p-5 text-sm text-text-muted glass-edge">{t("recentActivity.empty")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg bg-surface-low text-sm glass-edge">
          {data.map((item) => (
            <li key={item.id} className="flex items-start gap-3 px-5 py-2.5">
              <Icon
                name={item.success ? "check" : "close"}
                size={16}
                className={`mt-0.5 shrink-0 ${item.success ? "text-text-muted" : "text-danger"}`}
              />
              <span className="sr-only">{t(item.success ? "executionChart.success" : "executionChart.errors")}</span>
              <div className="grid min-w-0 flex-1 gap-x-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <p className="min-w-0 wrap-break-word">{item.ruleName}</p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-text-muted">
                  {labels.eventLabel(item.eventType)}
                  <Icon name="arrow_forward" size={12} className="rtl:rotate-180" />
                  {labels.actionLabel(item.actionType)}
                </p>
                {item.error && (
                  <p dir="auto" className="wrap-break-word text-danger md:col-span-2">
                    {item.error}
                  </p>
                )}
              </div>
              <Hint text={formatDateTime(item.executedAt)}>
                <time dateTime={item.executedAt} className="shrink-0 md:w-28 text-end text-text-muted">
                  {formatTimeAgo(item.executedAt)}
                </time>
              </Hint>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
