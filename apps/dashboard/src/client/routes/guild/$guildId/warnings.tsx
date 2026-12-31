import { useState } from "react";
import { useParams, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { EscalationRules } from "../../../features/warnings/components/EscalationRules";
import { WarningList } from "../../../features/warnings/components/WarningList";
import { WarningSettings } from "../../../features/warnings/components/WarningSettings";
import { useWarnings, useWarnPunishments } from "../../../features/warnings/hooks/useWarnings";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

export function WarningsPage() {
  const { t } = useTranslation("warnings");
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { user } = useSearch({ from: "/guild/$guildId/warnings" });
  const [userFilter, setUserFilter] = useState(user ?? "");
  const [page, setPage] = useState(1);

  // The same page of the same list as below, so it is one request.
  const { data: warnings, isLoading } = useWarnings(guildId, {
    userId: userFilter || undefined,
    page,
    limit: 10,
  });
  const { data: rules, isLoading: rulesLoading } = useWarnPunishments(guildId);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <Tabs defaultValue="warnings">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="warnings">{t("tabs.warnings")}</TabsTrigger>
            <TabsTrigger value="escalation">{t("tabs.escalation")}</TabsTrigger>
            <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          </TabsList>
          <StatLine
            stats={[
              { label: t("stats.totalWarnings"), value: warnings?.serverTotal ?? (isLoading ? "..." : "\u2014") },
              { label: t("stats.escalationRules"), value: rules?.length ?? (rulesLoading ? "..." : "\u2014") },
            ]}
          />
        </div>

        <TabsContent value="warnings" className="mt-4">
          <WarningList
            guildId={guildId}
            user={userFilter}
            page={page}
            onUser={(id) => {
              setUserFilter(id);
              setPage(1);
            }}
            onPage={setPage}
          />
        </TabsContent>
        <TabsContent value="escalation" className="mt-4">
          <EscalationRules guildId={guildId} />
        </TabsContent>
        <TabsContent value="settings" className="mt-4">
          <WarningSettings guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
