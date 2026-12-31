import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useAnalytics } from "../../../features/overview/hooks/useAnalytics";
import { AttentionList } from "../../../features/overview/components/AttentionList";
import { useOverview } from "../../../features/overview/hooks/useOverview";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { EmptyState } from "../../../shared/components/EmptyState";
import { useConstants } from "../../../shared/hooks/useConstants";
import { PageHeader } from "../../../shared/components/PageHeader";
import { CardGridSkeleton } from "../../../shared/ui/skeletons";
import { StatsCard } from "../../../shared/components/StatsCard";
import { ExecutionChart } from "../../../features/overview/components/ExecutionChart";
import { EventDistributionChart } from "../../../features/overview/components/EventDistributionChart";
import { RecentActivityFeed } from "../../../features/overview/components/RecentActivityFeed";
import { Button } from "../../../shared/ui/button";
import { Zap, CheckCircle, BarChart3, Target, RefreshCw } from "lucide-react";

/** How automation is doing. Only for people who may see its analytics. */
function AutomationSummary({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["overview", "common"]);
  const [days, setDays] = useState(7);
  const { data: analytics, isFetching } = useAnalytics(guildId, days);
  const { data: constants } = useConstants();

  if (!analytics) return <CardGridSkeleton />;

  const { summary } = analytics;

  return (
    <section aria-labelledby="automation-title" className="space-y-6">
      <h2 id="automation-title" className="font-label text-lg font-semibold">
        {t("common:nav.automation")}
      </h2>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatsCard
          label={t("stats.actionRules")}
          value={summary.totalRules}
          icon={Zap}
          accent="primary"
        />
        <StatsCard
          label={t("stats.activeNow")}
          value={summary.activeRules}
          icon={CheckCircle}
          accent="success"
        />
        <StatsCard
          label={t("stats.executions")}
          value={summary.totalExecutions.toLocaleString()}
          icon={BarChart3}
          accent="secondary"
        />
        <StatsCard
          label={t("stats.successRate")}
          value={`${summary.successRate}%`}
          icon={Target}
          accent={summary.successRate >= 90 ? "success" : "danger"}
        />
      </div>

      <div className="flex items-center gap-1">
        {[7, 30].map((d) => (
          <Button
            key={d}
            variant={days === d ? "default" : "ghost"}
            size="sm"
            onClick={() => setDays(d)}
          >
            {d}d
          </Button>
        ))}
        {isFetching && (
          <span role="status" aria-live="polite" className="ms-2 flex items-center text-text-muted">
            <RefreshCw size={14} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
            <span className="sr-only">{t("common:accessibility.loading")}</span>
          </span>
        )}
        {summary.recentErrors > 0 && (
          <span className="ms-auto flex items-center gap-1.5 rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger">
            {t("errorsInLast24h", { count: summary.recentErrors })}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ExecutionChart data={analytics.executionTrend} />
        </div>
        <div>
          <EventDistributionChart
            data={analytics.eventDistribution}
            constants={constants}
          />
        </div>
      </div>

      <RecentActivityFeed
        data={analytics.recentActivity}
        guildId={guildId}
        constants={constants}
      />
    </section>
  );
}

export function OverviewPage() {
  const { t } = useTranslation(["overview", "common"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: overview } = useOverview(guildId);
  const { can, isLoading: permissionsLoading } = usePermissions(guildId);

  if (!overview || permissionsLoading) return <CardGridSkeleton />;

  const seesNothing = Object.values(overview).every((value) => value === null);
  return (
    <div className="space-y-10">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {seesNothing && (
        <EmptyState icon="lock" title={t("common:load.noAccess")} />
      )}
      <AttentionList guildId={guildId} overview={overview} />
      {can("actions.analytics.view") && <AutomationSummary guildId={guildId} />}
    </div>
  );
}
