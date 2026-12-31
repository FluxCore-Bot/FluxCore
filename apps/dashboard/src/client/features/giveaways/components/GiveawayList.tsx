import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { formatTimeUntil } from "../../moderation/lib/caseStatus";
import { usePermissions } from "../../permissions/hooks/usePermissions";
import { ChannelName, RoleName } from "../../../shared/components/ChannelName";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { DetailPanel, Fact, Facts } from "../../../shared/components/DetailPanel";
import { EmptyState } from "../../../shared/components/EmptyState";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { MemberName } from "../../../shared/components/MemberName";
import { Pagination } from "../../../shared/components/Pagination";
import { usePeople } from "../../../shared/hooks/usePeople";
import { ApiError } from "../../../shared/lib/client";
import { formatDate, formatDateTime, formatNumber } from "../../../shared/lib/format";
import type { GiveawayItem } from "../../../shared/lib/schemas";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { Button } from "../../../shared/ui/button";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useEndGiveaway, useGiveaways, useRerollGiveaway } from "../hooks/useGiveaways";

export const GIVEAWAYS_PER_PAGE = 10;

interface GiveawayListProps {
  guildId: string;
  /** The running ones, or the ones that ended. */
  active: boolean;
  page: number;
  onPage: (page: number) => void;
}

export function GiveawayList({ guildId, active, page, onPage }: GiveawayListProps) {
  const { t, i18n } = useTranslation(["giveaways", "common"]);
  const canManage = usePermissions(guildId).can("giveaways.list.manage");
  const { data, isLoading } = useGiveaways(guildId, { active, page, limit: GIVEAWAYS_PER_PAGE });
  const endGiveaway = useEndGiveaway(guildId);
  const rerollGiveaway = useRerollGiveaway(guildId);
  const [openId, setOpenId] = useState<number>();
  /** The giveaway to end, or to draw new winners for. */
  const [confirming, setConfirming] = useState<GiveawayItem | null>(null);

  const giveaways = data?.giveaways ?? [];
  const people = usePeople(guildId, giveaways.flatMap((giveaway) => [giveaway.hostId, ...giveaway.winnerIds]));

  function confirm() {
    if (!confirming) return;
    const [mutation, done, failed] = active
      ? ([endGiveaway, "toast.ended", "toast.endFailed"] as const)
      : ([rerollGiveaway, "toast.rerolled", "toast.rerollFailed"] as const);
    mutation.mutate(confirming.id, {
      onSuccess: (outcome) => toastOutcome(t(done), outcome),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t(failed)),
    });
  }

  const action = (giveaway: GiveawayItem) =>
    canManage && (
      <Button
        variant="outline"
        size="sm"
        className={`pointer-coarse:h-11 ${active ? "text-danger hover:text-danger" : ""}`}
        onClick={() => setConfirming(giveaway)}
        disabled={endGiveaway.isPending || rerollGiveaway.isPending}
      >
        {t(active ? "actions.end" : "actions.reroll")}
      </Button>
    );

  if (isLoading) return <TableSkeleton columns={5} />;
  if (giveaways.length === 0) return <EmptyState icon="celebration" title={t("empty")} />;

  return (
    <div className="space-y-4">
      <ListTable>
        <TableHeader>
          <TableRow>
            <TableHead>{t("table.prize")}</TableHead>
            <TableHead className={active ? "hidden md:table-cell" : ""}>{t("table.winners")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("table.entries")}</TableHead>
            <TableHead className={active ? "" : "hidden md:table-cell"}>
              {t(active ? "table.endsIn" : "statuses.ended")}
            </TableHead>
            {canManage && (
              <TableHead className="hidden md:table-cell">
                <span className="sr-only">{t(active ? "actions.end" : "actions.reroll")}</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {giveaways.map((giveaway) => {
            const [first, ...others] = giveaway.winnerIds;
            return (
              <ListRow key={giveaway.id} open={giveaway.id === openId} onOpen={() => setOpenId(giveaway.id)}>
                <TableCell>
                  <OpenButton
                    open={giveaway.id === openId}
                    onOpen={() => setOpenId(giveaway.id)}
                    className="h-auto py-1.5 font-body text-sm whitespace-normal text-text"
                  >
                    {giveaway.prize}
                  </OpenButton>
                </TableCell>
                {active ? (
                  <TableCell className="hidden tabular-nums md:table-cell">{giveaway.winners}</TableCell>
                ) : (
                  <TableCell>
                    <span className="flex items-center gap-2">
                      {first ? <MemberName guildId={guildId} id={first} people={people} /> : t("common:labels.none")}
                      {others.length > 0 && <span className="text-text-muted">+{others.length}</span>}
                    </span>
                  </TableCell>
                )}
                <TableCell className="hidden tabular-nums md:table-cell">
                  {formatNumber(giveaway.entrantIds.length)}
                </TableCell>
                <TableCell className={active ? "text-text-muted" : "hidden text-text-muted md:table-cell"}>
                  {active ? formatTimeUntil(giveaway.endsAt, Date.now(), i18n.language) : formatDate(giveaway.endsAt)}
                </TableCell>
                {canManage && <TableCell className="hidden text-end md:table-cell">{action(giveaway)}</TableCell>}
              </ListRow>
            );
          })}
        </TableBody>
      </ListTable>

      <Pagination page={page} totalPages={Math.ceil((data?.total ?? 0) / GIVEAWAYS_PER_PAGE)} onPage={onPage} />

      <DetailPanel
        item={giveaways.find((giveaway) => giveaway.id === openId)}
        items={giveaways}
        onOpen={(giveaway) => setOpenId(giveaway.id)}
        onClose={() => setOpenId(undefined)}
        title={(giveaway) => giveaway.prize}
        footer={action}
      >
        {(giveaway) => (
          <Facts>
            {!active && (
              <Fact label={t("table.winners")}>
                {giveaway.winnerIds.length > 0 ? (
                  <ul className="space-y-2">
                    {giveaway.winnerIds.map((id) => (
                      <li key={id}>
                        <MemberName guildId={guildId} id={id} people={people} showId />
                      </li>
                    ))}
                  </ul>
                ) : (
                  t("common:labels.none")
                )}
              </Fact>
            )}
            <Fact label={t("form.winnersCount")}>{giveaway.winners}</Fact>
            <Fact label={t("table.entries")}>{formatNumber(giveaway.entrantIds.length)}</Fact>
            <Fact label={t(active ? "table.endsIn" : "statuses.ended")}>{formatDateTime(giveaway.endsAt)}</Fact>
            <Fact label={t("form.channel")}>
              <ChannelName guildId={guildId} id={giveaway.channelId} />
            </Fact>
            {giveaway.requiredRoleIds.length > 0 && (
              <Fact label={t("form.requiredRole")}>
                {giveaway.requiredRoleIds.map((id) => (
                  <RoleName key={id} guildId={guildId} id={id} />
                ))}
              </Fact>
            )}
          </Facts>
        )}
      </DetailPanel>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => { if (!open) setConfirming(null); }}
        title={
          active
            ? `${t("actions.end")}: ${confirming?.prize ?? ""}`
            : t("rerollTitle", { prize: confirming?.prize })
        }
        description={t(active ? "common:confirm.deleteMessage" : "rerollDesc")}
        confirmLabel={t(active ? "actions.end" : "actions.reroll")}
        destructive={active}
        onConfirm={confirm}
      />
    </div>
  );
}
