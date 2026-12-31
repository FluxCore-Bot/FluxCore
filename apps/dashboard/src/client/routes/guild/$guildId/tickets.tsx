import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { TICKETS_PER_PAGE, TicketList } from "../../../features/tickets/components/TicketList";
import { TicketPanels } from "../../../features/tickets/components/TicketPanels";
import { TicketSettingsForm } from "../../../features/tickets/components/TicketSettingsForm";
import { useTicketPanels, useTickets, useTicketSettings } from "../../../features/tickets/hooks/useTickets";
import { LoadError } from "../../../shared/components/LoadError";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { FormSkeleton } from "../../../shared/ui/skeletons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

export function TicketsPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("tickets");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");

  // The same page of the same list as below, so it is one request.
  const { data, isLoading } = useTickets(guildId, {
    page,
    limit: TICKETS_PER_PAGE,
    status: status || undefined,
  });
  const { data: panels, isLoading: panelsLoading } = useTicketPanels(guildId);
  const count = (value: number | undefined, loading: boolean) => value ?? (loading ? "..." : "\u2014");

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <Tabs defaultValue="tickets">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="tickets">{t("tabs.activeTickets")}</TabsTrigger>
            <TabsTrigger value="panels">{t("tabs.panelBuilder")}</TabsTrigger>
            <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          </TabsList>
          <StatLine
            stats={[
              { label: t("stats.totalTickets"), value: count(data?.counts.total, isLoading) },
              { label: t("stats.open"), value: count(data?.counts.open, isLoading) },
              { label: t("stats.claimed"), value: count(data?.counts.claimed, isLoading) },
              { label: t("stats.panels"), value: count(panels?.length, panelsLoading) },
            ]}
          />
        </div>

        <TabsContent value="tickets" className="mt-4">
          <TicketList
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
        <TabsContent value="panels" className="mt-4">
          <TicketPanels guildId={guildId} />
        </TabsContent>
        {/* Stays mounted, so looking at another tab does not drop unsaved edits. */}
        <TabsContent value="settings" forceMount className="mt-4 data-[state=inactive]:hidden">
          <Settings guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Settings({ guildId }: { guildId: string }) {
  const { data: settings, isLoading, error, refetch } = useTicketSettings(guildId);
  if (isLoading) return <FormSkeleton />;
  if (!settings) return <LoadError error={error} onRetry={() => void refetch()} />;
  return <TicketSettingsForm guildId={guildId} settings={settings} />;
}
