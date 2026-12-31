import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AccessSummary } from "../../../features/overview/components/AccessSummary";
import { AttentionList } from "../../../features/overview/components/AttentionList";
import { ExecutionChart } from "../../../features/overview/components/ExecutionChart";
import { RecentActivity } from "../../../features/overview/components/RecentActivity";
import { TopEvents } from "../../../features/overview/components/TopEvents";
import { useAnalytics } from "../../../features/overview/hooks/useAnalytics";
import { useOverview } from "../../../features/overview/hooks/useOverview";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { formatDays, formatNumber } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/button";
import { CardGridSkeleton } from "../../../shared/ui/skeletons";

const PERIODS = [7, 30];

/** How automation is doing. Only for people who may see its analytics. */
function AutomationSummary({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["overview", "common"]);
  const [days, setDays] = useState(PERIODS[0]);
  const { data: analytics, isPlaceholderData } = useAnalytics(guildId, days);

  if (!analytics) return <CardGridSkeleton />;
  const { summary } = analytics;

  return (
    <section aria-labelledby="automation-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="automation-title" className="text-base font-semibold">
          {t("common:nav.automation")}
        </h2>
        <div className="flex gap-1">
          {PERIODS.map((period) => (
            <Button
              key={period}
              variant={days === period ? "secondary" : "ghost"}
              size="sm"
              className="pointer-coarse:h-11"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
            >
              {formatDays(period)}
            </Button>
          ))}
        </div>
      </div>

      {/* The old period stays readable, dimmed, until the new one is here. */}
      <div aria-busy={isPlaceholderData} className={`space-y-6 transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}>
        <div className="space-y-4">
          <div data-testid="analytics-stats">
            <StatLine
              stats={[
                { label: t("stats.actionRules"), value: formatNumber(summary.totalRules) },
                { label: t("stats.activeNow"), value: formatNumber(summary.activeRules) },
                { label: t("stats.executions"), value: formatNumber(summary.totalExecutions) },
                {
                  label: t("stats.successRate"),
                  // Nothing ran, so there is no rate. The server says 100.
                  value: summary.totalExecutions > 0 ? `${summary.successRate}%` : "\u2014",
                },
              ]}
            />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <ExecutionChart data={analytics.executionTrend} days={days} />
            <TopEvents data={analytics.eventDistribution} />
          </div>
        </div>
        <RecentActivity guildId={guildId} data={analytics.recentActivity} />
      </div>
    </section>
  );
}

export function OverviewPage() {
  const { t } = useTranslation(["overview", "common"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: overview } = useOverview(guildId);
  const { can, isLoading: permissionsLoading } = usePermissions(guildId);

  if (!overview || permissionsLoading) return <CardGridSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <AttentionList guildId={guildId} overview={overview} />
      {can("actions.analytics.view") ? (
        <AutomationSummary guildId={guildId} />
      ) : (
        <AccessSummary guildId={guildId} />
      )}
    </div>
  );
}
