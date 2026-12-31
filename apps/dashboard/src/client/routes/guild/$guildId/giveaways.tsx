import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { ApiError } from "../../../shared/lib/client";
import { MemberName } from "../../../shared/components/MemberName";
import { usePeople } from "../../../shared/hooks/usePeople";
import type { GiveawayItem } from "../../../shared/lib/schemas";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { PageHeader } from "../../../shared/components/PageHeader";
import {
  useGiveaways,
  useCreateGiveaway,
  useEndGiveaway,
  useRerollGiveaway,
} from "../../../features/giveaways/hooks/useGiveaways";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Label } from "../../../shared/ui/label";
import { Card } from "../../../shared/ui/card";
import { Badge } from "../../../shared/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../shared/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Separator } from "../../../shared/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import { StatsCard } from "../../../shared/components/StatsCard";
import { PageSkeleton, TableSkeleton } from "../../../shared/ui/skeletons";
import { Gift, Archive, Users } from "lucide-react";
import { formatDate } from "../../../shared/lib/format";

function formatTimeRemaining(endsAt: string): string {
  const end = new Date(endsAt).getTime();
  const now = Date.now();
  const diff = end - now;

  if (diff <= 0) return "Ended";

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

export function GiveawaysPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("giveaways");
  const [activePage, setActivePage] = useState(1);
  const [pastPage, setPastPage] = useState(1);

  // Data
  const { data: activeData, isLoading: activeLoading } = useGiveaways(guildId, {
    active: true,
    page: activePage,
    limit: 10,
  });
  const { data: pastData, isLoading: pastLoading } = useGiveaways(guildId, {
    active: false,
    page: pastPage,
    limit: 10,
  });

  // Mutations
  const createGiveaway = useCreateGiveaway(guildId);
  const endGiveaway = useEndGiveaway(guildId);
  const rerollGiveaway = useRerollGiveaway(guildId);

  // Form state
  const [prize, setPrize] = useState("");
  const [channelId, setChannelId] = useState<string | null>(null);
  const [winnersCount, setWinnersCount] = useState("1");
  const [durationValue, setDurationValue] = useState("1");
  const [durationUnit, setDurationUnit] = useState("h");
  const [requiredRoleId, setRequiredRoleId] = useState<string | null>(null);

  // Confirmation dialog state
  const [endConfirmId, setEndConfirmId] = useState<number | null>(null);

  const activeTotalPages = activeData
    ? Math.max(1, Math.ceil(activeData.total / 10))
    : 1;
  const pastTotalPages = pastData
    ? Math.max(1, Math.ceil(pastData.total / 10))
    : 1;

  function handleCreate() {
    if (!prize.trim()) {
      toast.error(t("toast.createFailed"));
      return;
    }
    if (!channelId) {
      toast.error(t("toast.createFailed"));
      return;
    }

    const dur = parseFloat(durationValue);
    if (!Number.isFinite(dur) || dur <= 0) {
      toast.error(t("toast.createFailed"));
      return;
    }

    const unitMultipliers: Record<string, number> = {
      m: 60_000,
      h: 3_600_000,
      d: 86_400_000,
      w: 604_800_000,
    };
    const durationMs = dur * (unitMultipliers[durationUnit] ?? 3_600_000);

    const winners = parseInt(winnersCount, 10);
    if (!Number.isFinite(winners) || winners < 1 || winners > 20) {
      toast.error(t("toast.createFailed"));
      return;
    }

    const requiredRoleIds = requiredRoleId ? [requiredRoleId] : undefined;

    createGiveaway.mutate(
      {
        channelId: channelId,
        prize: prize.trim(),
        winners,
        durationMs,
        requiredRoleIds,
      },
      {
        onSuccess: () => {
          toast.success(t("toast.created"));
          setPrize("");
          setChannelId(null);
          setWinnersCount("1");
          setDurationValue("1");
          setRequiredRoleId(null);
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.createFailed")),
      },
    );
  }

  const [rerolling, setRerolling] = useState<GiveawayItem | null>(null);
  const people = usePeople(guildId, (pastData?.giveaways ?? []).flatMap((g) => g.winnerIds));

  function handleEnd(id: number) {
    endGiveaway.mutate(id, {
      onSuccess: (done) => toastOutcome(t("toast.ended"), done),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.endFailed")),
    });
  }

  function handleReroll(id: number) {
    rerollGiveaway.mutate(id, {
      onSuccess: (done) => toastOutcome(t("toast.rerolled"), done),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.rerollFailed")),
    });
  }

  if (activeLoading && pastLoading) {
    return <PageSkeleton stats={3} tabCount={3} content="table" />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          label={t("stats.activeGiveaways")}
          value={activeLoading ? "..." : activeData?.total ?? 0}
          icon={Gift}
          accent="success"
        />
        <StatsCard
          label={t("stats.pastGiveaways")}
          value={pastLoading ? "..." : pastData?.total ?? 0}
          icon={Archive}
          accent="primary"
        />
        <StatsCard
          label={t("stats.totalEntries")}
          value={activeLoading
            ? "..."
            : (activeData?.giveaways ?? []).reduce(
                (sum, g) => sum + g.entrantIds.length,
                0,
              )}
          icon={Users}
          accent="secondary"
        />
      </div>

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">{t("statuses.active")}</TabsTrigger>
          <TabsTrigger value="past">{t("statuses.ended")}</TabsTrigger>
          <TabsTrigger value="create">{t("common:actions.create")}</TabsTrigger>
        </TabsList>

        {/* Active Giveaways */}
        <TabsContent value="active">
          <Card className="bg-surface-container p-6 glass-edge">
            {activeLoading ? (
              <TableSkeleton columns={6} />
            ) : activeData && activeData.giveaways.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">{t("table.status")}</TableHead>
                        <TableHead>{t("table.prize")}</TableHead>
                        <TableHead>{t("table.winners")}</TableHead>
                        <TableHead>{t("table.entries")}</TableHead>
                        <TableHead>{t("table.endsIn")}</TableHead>
                        <TableHead className="w-24" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activeData.giveaways.map((g) => (
                        <TableRow key={g.id}>
                          <TableCell className="font-mono text-xs font-bold">
                            #{g.id}
                          </TableCell>
                          <TableCell className="font-medium">{g.prize}</TableCell>
                          <TableCell>{g.winners}</TableCell>
                          <TableCell>{g.entrantIds.length}</TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {formatTimeRemaining(g.endsAt)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setEndConfirmId(g.id)}
                              disabled={endGiveaway.isPending}
                            >
                              {t("actions.end")}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {activeTotalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-sm text-text-muted">
                      Page {activePage} of {activeTotalPages} ({activeData.total} total)
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                        disabled={activePage <= 1}
                      >
                        {t("common:actions.back")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setActivePage((p) => Math.min(activeTotalPages, p + 1))
                        }
                        disabled={activePage >= activeTotalPages}
                      >
                        {t("common:actions.next")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon="celebration"
                title={t("empty")}
                description={t("subtitle")}
              />
            )}
          </Card>
        </TabsContent>

        {/* Past Giveaways */}
        <TabsContent value="past">
          <Card className="bg-surface-container p-6 glass-edge">
            {pastLoading ? (
              <TableSkeleton columns={6} />
            ) : pastData && pastData.giveaways.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">{t("table.status")}</TableHead>
                        <TableHead>{t("table.prize")}</TableHead>
                        <TableHead>{t("table.winners")}</TableHead>
                        <TableHead>{t("table.entries")}</TableHead>
                        <TableHead>{t("statuses.ended")}</TableHead>
                        <TableHead className="w-24" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pastData.giveaways.map((g) => (
                        <TableRow key={g.id}>
                          <TableCell className="font-mono text-xs font-bold">
                            #{g.id}
                          </TableCell>
                          <TableCell className="font-medium">{g.prize}</TableCell>
                          <TableCell>
                            {g.winnerIds.length > 0 ? (
                              <div className="space-y-2">
                                {g.winnerIds.map((id) => (
                                  <MemberName key={id} guildId={guildId} id={id} people={people} />
                                ))}
                              </div>
                            ) : (
                              t("common:labels.none")
                            )}
                          </TableCell>
                          <TableCell>{g.entrantIds.length}</TableCell>
                          <TableCell>
                            {formatDate(g.endsAt)}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setRerolling(g)}
                              disabled={rerollGiveaway.isPending}
                            >
                              {t("actions.reroll")}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {pastTotalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-sm text-text-muted">
                      Page {pastPage} of {pastTotalPages} ({pastData.total} total)
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPastPage((p) => Math.max(1, p - 1))}
                        disabled={pastPage <= 1}
                      >
                        {t("common:actions.back")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPastPage((p) => Math.min(pastTotalPages, p + 1))
                        }
                        disabled={pastPage >= pastTotalPages}
                      >
                        {t("common:actions.next")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon="celebration"
                title={t("empty")}
                description={t("subtitle")}
              />
            )}
          </Card>
        </TabsContent>

        {/* Create Giveaway */}
        <TabsContent value="create">
          <Card className="bg-surface-container p-6 glass-edge">
            <h3 className="mb-4 font-label text-lg font-semibold">{t("actions.create")}</h3>
            <p className="mb-6 text-sm text-text-muted">
              {t("subtitle")}
            </p>

            <div className="space-y-4">
              <div>
                <Label htmlFor="gw-prize">{t("form.prize")}</Label>
                <Input
                  id="gw-prize"
                  placeholder={t("form.prize")}
                  value={prize}
                  onChange={(e) => setPrize(e.target.value)}
                  maxLength={256}
                />
              </div>

              <div>
                <Label htmlFor="gw-channel">{t("form.channel")}</Label>
                <DiscordSelect id="gw-channel"
                  guildId={guildId}
                  type="text"
                  value={channelId}
                  onValueChange={setChannelId}
                  placeholder={t("form.channel")}
                />
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div>
                  <Label htmlFor="gw-duration">{t("form.duration")}</Label>
                  <Input
                    id="gw-duration"
                    type="number"
                    min={1}
                    placeholder="1"
                    value={durationValue}
                    onChange={(e) => setDurationValue(e.target.value)}
                    className="w-24"
                  />
                </div>
                <div>
                  <Label htmlFor="giveaways-field-1">{t("common:labels.type")}</Label>
                  <Select value={durationUnit} onValueChange={setDurationUnit}>
                    <SelectTrigger id="giveaways-field-1" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="m">{t("common:time.minutes")}</SelectItem>
                      <SelectItem value="h">{t("common:time.hours")}</SelectItem>
                      <SelectItem value="d">{t("common:time.days")}</SelectItem>
                      <SelectItem value="w">{t("common:time.weeks")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="gw-winners">{t("form.winnersCount")}</Label>
                <Input
                  id="gw-winners"
                  type="number"
                  min={1}
                  max={20}
                  value={winnersCount}
                  onChange={(e) => setWinnersCount(e.target.value)}
                  className="w-24"
                />
              </div>

              <div>
                <Label htmlFor="gw-role">{t("form.requiredRole")} ({t("common:labels.optional")})</Label>
                <DiscordSelect id="gw-role"
                  guildId={guildId}
                  type="role"
                  value={requiredRoleId}
                  onValueChange={setRequiredRoleId}
                  placeholder={t("form.requiredRole")}
                  allowNone
                />
              </div>

              <Separator />

              <Button
                onClick={handleCreate}
                disabled={createGiveaway.isPending}
              >
                {t("actions.create")}
              </Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* End Giveaway Confirmation */}
      <ConfirmDialog
        open={rerolling !== null}
        onOpenChange={(open) => { if (!open) setRerolling(null); }}
        title={t("rerollTitle", { prize: rerolling?.prize })}
        description={t("rerollDesc")}
        confirmLabel={t("actions.reroll")}
        onConfirm={() => {
          if (rerolling) handleReroll(rerolling.id);
        }}
      />
      <ConfirmDialog
        open={endConfirmId !== null}
        onOpenChange={(open) => { if (!open) setEndConfirmId(null); }}
        title={t("actions.end")}
        description={t("common:confirm.deleteMessage")}
        confirmLabel={t("actions.end")}
        destructive
        onConfirm={() => {
          if (endConfirmId !== null) handleEnd(endConfirmId);
          setEndConfirmId(null);
        }}
      />
    </div>
  );
}
