import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { SUGGESTIONS_PER_PAGE, SuggestionList } from "../../../features/suggestions/components/SuggestionList";
import { SuggestionSettings } from "../../../features/suggestions/components/SuggestionSettings";
import { useSuggestions, useSuggestionSettings } from "../../../features/suggestions/hooks/useSuggestions";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { Badge } from "../../../shared/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

export function SuggestionsPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["suggestions", "common"]);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");

  // The same page of the same list as below, so it is one request.
  const { data, isLoading } = useSuggestions(guildId, {
    status: status === "all" ? undefined : status,
    page,
    limit: SUGGESTIONS_PER_PAGE,
  });
  const { data: settings } = useSuggestionSettings(guildId);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <Tabs defaultValue="suggestions">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="suggestions">{t("tabs.suggestions")}</TabsTrigger>
            <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-3">
            {/* Only what stops members from suggesting anything. */}
            {settings && !settings.enabled && (
              <Badge variant="warning">
                {t("stats.systemStatus")}: {t("common:labels.disabled")}
              </Badge>
            )}
            {settings && !settings.channelId && <Badge variant="warning">{t("stats.channel.notSet")}</Badge>}
            <StatLine
              stats={[{ label: t("stats.totalSuggestions"), value: data?.total ?? (isLoading ? "..." : "\u2014") }]}
            />
          </div>
        </div>

        <TabsContent value="suggestions" className="mt-4">
          <SuggestionList
            guildId={guildId}
            status={status}
            page={page}
            onStatus={(next) => {
              setStatus(next);
              setPage(1);
            }}
            onPage={setPage}
          />
        </TabsContent>
        <TabsContent value="settings" className="mt-4">
          <SuggestionSettings guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
