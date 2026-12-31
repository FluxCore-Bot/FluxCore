import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { StarboardSettings } from "../../../features/starboard/components/StarboardSettings";
import { useStarboardEntries, useStarboardSettings } from "../../../features/starboard/hooks/useStarboard";
import { ChannelName } from "../../../shared/components/ChannelName";
import { EmptyState } from "../../../shared/components/EmptyState";
import { ListTable } from "../../../shared/components/ListTable";
import { MemberName } from "../../../shared/components/MemberName";
import { PageHeader } from "../../../shared/components/PageHeader";
import { Pagination } from "../../../shared/components/Pagination";
import { StatLine } from "../../../shared/components/StatLine";
import { usePeople } from "../../../shared/hooks/usePeople";
import { discordLink } from "../../../shared/lib/discordLinks";
import { formatDate } from "../../../shared/lib/format";
import { Badge } from "../../../shared/ui/badge";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

const PAGE_SIZE = 20;

export function StarboardPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["starboard", "common", "suggestions"]);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useStarboardEntries(guildId, page);
  const { data: settings } = useStarboardSettings(guildId);
  const people = usePeople(guildId, (data?.entries ?? []).map((entry) => entry.authorId));

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <Tabs defaultValue="entries">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="entries">{t("tabs.starredMessages")}</TabsTrigger>
            <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-3">
            {/* Only what stops messages from being posted at all. */}
            {settings && !settings.enabled && <Badge variant="warning">{t("common:labels.disabled")}</Badge>}
            {settings && !settings.channelId && (
              <Badge variant="warning">{t("suggestions:stats.channel.notSet")}</Badge>
            )}
            <StatLine
              stats={[{ label: t("tabs.starredMessages"), value: data?.total ?? (isLoading ? "..." : "\u2014") }]}
            />
          </div>
        </div>

        <TabsContent value="entries" className="mt-4 space-y-4">
          {isLoading ? (
            <TableSkeleton columns={5} />
          ) : !data?.entries.length ? (
            <EmptyState icon="star" title={t("messages.noMessages")} description={t("subtitle")} />
          ) : (
            <ListTable>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("messages.table.author")}</TableHead>
                  <TableHead>{t("messages.table.stars")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("messages.table.channel")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("messages.table.date")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("messages.table.original")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.entries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <MemberName guildId={guildId} id={entry.authorId} people={people} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {settings?.emoji ?? "\u2B50"} {entry.starCount}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <ChannelName guildId={guildId} id={entry.originalChannelId} />
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                      {formatDate(entry.createdAt)}
                    </TableCell>
                    <TableCell className="text-end">
                      <a
                        href={discordLink(guildId, entry.originalChannelId, entry.originalMessageId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent pointer-coarse:py-3"
                      >
                        {t("common:actions.openInDiscord")}
                      </a>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
          )}
          <Pagination page={page} totalPages={Math.ceil((data?.total ?? 0) / PAGE_SIZE)} onPage={setPage} />
        </TabsContent>
        {/* Stays mounted, so looking at another tab does not drop unsaved edits. */}
        <TabsContent value="settings" forceMount className="mt-4 data-[state=inactive]:hidden">
          <StarboardSettings guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
