import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Leaderboard, RANKS_PER_PAGE } from "../../../features/leveling/components/Leaderboard";
import { LevelRewards } from "../../../features/leveling/components/LevelRewards";
import { LevelSettingsForm } from "../../../features/leveling/components/LevelSettingsForm";
import { XpMultipliers } from "../../../features/leveling/components/XpMultipliers";
import { useLeaderboard, useLevelRewards, useLevelSettings } from "../../../features/leveling/hooks/useLeveling";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { Badge } from "../../../shared/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

export function LevelingPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("leveling");
  const [page, setPage] = useState(1);
  // The same page of the same list as below, so it is one request.
  const { data: ranks, isLoading } = useLeaderboard(guildId, { page, limit: RANKS_PER_PAGE });
  const { data: rewards, isLoading: rewardsLoading } = useLevelRewards(guildId);
  const { data: settings } = useLevelSettings(guildId);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <Tabs defaultValue="leaderboard">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="leaderboard">{t("tabs.leaderboard")}</TabsTrigger>
            <TabsTrigger value="rewards">{t("tabs.roleRewards")}</TabsTrigger>
            <TabsTrigger value="multipliers">{t("tabs.multipliers")}</TabsTrigger>
            <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-3">
            {settings && !settings.enabled && (
              <Badge variant="warning">
                {t("stats.systemStatus")}: {t("stats.disabled")}
              </Badge>
            )}
            <StatLine
              stats={[
                { label: t("stats.rankedMembers"), value: ranks?.total ?? (isLoading ? "..." : "\u2014") },
                { label: t("stats.roleRewards"), value: rewards?.length ?? (rewardsLoading ? "..." : "\u2014") },
              ]}
            />
          </div>
        </div>

        <TabsContent value="leaderboard" className="mt-4">
          <Leaderboard guildId={guildId} page={page} onPage={setPage} />
        </TabsContent>
        <TabsContent value="rewards" className="mt-4">
          <LevelRewards guildId={guildId} />
        </TabsContent>
        <TabsContent value="multipliers" className="mt-4">
          <XpMultipliers guildId={guildId} />
        </TabsContent>
        {/* Stays mounted, so looking at another tab does not drop unsaved edits. */}
        <TabsContent value="settings" forceMount className="mt-4 data-[state=inactive]:hidden">
          <LevelSettingsForm guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
