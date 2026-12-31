import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GiveawayCreator } from "../../../features/giveaways/components/GiveawayCreator";
import { GIVEAWAYS_PER_PAGE, GiveawayList } from "../../../features/giveaways/components/GiveawayList";
import { useGiveaways } from "../../../features/giveaways/hooks/useGiveaways";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { PanelPresence } from "../../../shared/components/PanelPresence";
import { Icon } from "../../../shared/components/Icon";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { Button } from "../../../shared/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

export function GiveawaysPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("giveaways");
  const canManage = usePermissions(guildId).can("giveaways.list.manage");
  const [activePage, setActivePage] = useState(1);
  const [endedPage, setEndedPage] = useState(1);
  const [creating, setCreating] = useState(false);

  // The same pages of the same lists as below, so these are not extra requests.
  const running = useGiveaways(guildId, { active: true, page: activePage, limit: GIVEAWAYS_PER_PAGE });
  const ended = useGiveaways(guildId, { active: false, page: endedPage, limit: GIVEAWAYS_PER_PAGE });
  const total = (query: typeof running) => query.data?.total ?? (query.isLoading ? "..." : "\u2014");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          canManage && (
            <Button onClick={() => setCreating(true)}>
              <Icon name="add" size={16} />
              {t("actions.create")}
            </Button>
          )
        }
      />

      <Tabs defaultValue="active">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="active">{t("statuses.active")}</TabsTrigger>
            <TabsTrigger value="ended">{t("statuses.ended")}</TabsTrigger>
          </TabsList>
          <StatLine
            stats={[
              { label: t("stats.activeGiveaways"), value: total(running) },
              { label: t("stats.pastGiveaways"), value: total(ended) },
            ]}
          />
        </div>
        <TabsContent value="active" className="mt-4">
          <GiveawayList guildId={guildId} active page={activePage} onPage={setActivePage} />
        </TabsContent>
        <TabsContent value="ended" className="mt-4">
          <GiveawayList guildId={guildId} active={false} page={endedPage} onPage={setEndedPage} />
        </TabsContent>
      </Tabs>

      <PanelPresence>
        {creating && <GiveawayCreator guildId={guildId} onClose={() => setCreating(false)} />}
      </PanelPresence>
    </div>
  );
}
