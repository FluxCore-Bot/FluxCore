import { useState } from "react";
import { useParams, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../shared/lib/client";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { LoadError } from "../../../shared/components/LoadError";
import { PageHeader } from "../../../shared/components/PageHeader";
import {
  useWarnings,
  useDeleteWarning,
  useClearUserWarnings,
  useWarnPunishments,
  useAddPunishment,
  useRemovePunishment,
  useWarnSettings,
  useUpdateWarnSettings,
} from "../../../features/warnings/hooks/useWarnings";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { Card } from "../../../shared/ui/card";
import { StatsCard } from "../../../shared/components/StatsCard";
import { Switch } from "../../../shared/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../shared/ui/table";
import { Separator } from "../../../shared/ui/separator";
import { Icon } from "../../../shared/components/Icon";
import { Search } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import { AlertTriangle, TrendingUp, MessageSquare } from "lucide-react";
import { PageSkeleton, TableSkeleton, FormSkeleton } from "../../../shared/ui/skeletons";

export function WarningsPage() {
  const { t } = useTranslation("warnings");
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { user } = useSearch({ from: "/guild/$guildId/warnings" });
  const [userFilter, setUserFilter] = useState(user ?? "");
  const [page, setPage] = useState(1);

  // Warnings data
  const { data: warningsData, isLoading: warningsLoading } = useWarnings(guildId, {
    userId: userFilter || undefined,
    page,
    limit: 10,
  });
  const deleteWarning = useDeleteWarning(guildId);
  const clearUserWarnings = useClearUserWarnings(guildId);

  // Punishments data
  const { data: punishments, isLoading: punishmentsLoading, error: punishmentsError, refetch: refetchPunishments } = useWarnPunishments(guildId);
  const addPunishment = useAddPunishment(guildId);
  const removePunishment = useRemovePunishment(guildId);

  // Settings data
  const { data: settings, isLoading: settingsLoading, error: settingsError, refetch: refetchSettings } = useWarnSettings(guildId);
  const updateSettings = useUpdateWarnSettings(guildId);

  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [removePunishmentConfirmId, setRemovePunishmentConfirmId] = useState<number | null>(null);

  // Punishment form state
  const [newThreshold, setNewThreshold] = useState("");
  const [newAction, setNewAction] = useState("timeout");
  const [newDuration, setNewDuration] = useState("");
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [maxWarningsError, setMaxWarningsError] = useState<string | null>(null);

  const totalPages = warningsData ? Math.max(1, Math.ceil(warningsData.total / 10)) : 1;

  function handleDeleteWarning(id: number) {
    setDeleteConfirmId(id);
  }

  function confirmDeleteWarning() {
    if (deleteConfirmId === null) return;
    deleteWarning.mutate(deleteConfirmId, {
      onSuccess: () => toast.success(t("toast.warningRemoved")),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.warningsFailed")),
    });
    setDeleteConfirmId(null);
  }

  function handleClearUserWarnings() {
    if (!userFilter) {
      toast.error(t("toast.enterUserId"));
      return;
    }
    clearUserWarnings.mutate(userFilter, {
      onSuccess: () => {
        toast.success(t("toast.allCleared"));
        setUserFilter("");
      },
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.clearFailed")),
    });
  }

  function handleAddPunishment() {
    const threshold = parseInt(newThreshold, 10);
    if (!Number.isFinite(threshold) || threshold < 1) {
      setThresholdError(t("toast.thresholdInvalid"));
      toast.error(t("toast.thresholdInvalid"));
      return;
    }
    setThresholdError(null);
    const duration = newAction === "timeout" && newDuration
      ? parseInt(newDuration, 10)
      : undefined;

    addPunishment.mutate(
      { threshold, action: newAction, duration },
      {
        onSuccess: () => {
          toast.success(t("toast.thresholdAdded"));
          setNewThreshold("");
          setNewDuration("");
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.thresholdFailed")),
      },
    );
  }

  function handleRemovePunishment(id: number) {
    setRemovePunishmentConfirmId(id);
  }

  function confirmRemovePunishment() {
    if (removePunishmentConfirmId === null) return;
    removePunishment.mutate(removePunishmentConfirmId, {
      onSuccess: () => toast.success(t("toast.thresholdRemoved")),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.removeFailed")),
    });
    setRemovePunishmentConfirmId(null);
  }

  function handleToggleSetting(key: "dmOnWarn" | "reasonRequired", value: boolean) {
    updateSettings.mutate(
      { [key]: value },
      {
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.settingFailed")),
      },
    );
  }

  function handleMaxWarningsChange(value: string) {
    const num = parseInt(value, 10);
    if (!Number.isFinite(num) || num < 0) {
      setMaxWarningsError(t("toast.thresholdInvalid"));
      return;
    }
    setMaxWarningsError(null);
    updateSettings.mutate(
      { maxWarnings: num },
      {
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.settingFailed")),
      },
    );
  }

  if (warningsLoading && punishmentsLoading && settingsLoading) return <PageSkeleton stats={3} tabCount={3} content="table" />;

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          label={t("stats.totalWarnings")}
          value={warningsLoading ? "..." : warningsData?.total ?? "\u2014"}
          icon={AlertTriangle}
          accent="primary"
        />
        <StatsCard
          label={t("stats.escalationRules")}
          value={punishmentsLoading ? "..." : punishments?.length ?? "\u2014"}
          icon={TrendingUp}
          accent="warning"
        />
        <StatsCard
          label={t("stats.dmOnWarn")}
          value={settingsLoading ? "..." : !settings ? "\u2014" : settings.dmOnWarn ? t("common:labels.enabled") : t("common:labels.disabled")}
          icon={MessageSquare}
          accent="success"
        />
      </div>

      <Tabs defaultValue="warnings">
        <TabsList>
          <TabsTrigger value="warnings">{t("tabs.warnings")}</TabsTrigger>
          <TabsTrigger value="escalation">{t("tabs.escalation")}</TabsTrigger>
          <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
        </TabsList>

        {/* Warnings Table */}
        <TabsContent value="warnings">
          <Card className="bg-surface-container p-6 glass-edge">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute inset-s-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" strokeWidth={1.5} />
                  <Input
                    placeholder={t("filter.userPlaceholder")}
                    value={userFilter}
                    onChange={(e) => {
                      setUserFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-64 ps-9"
                  />
                </div>
                {userFilter && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleClearUserWarnings}
                    disabled={clearUserWarnings.isPending}
                  >
                    {t("filter.clearAll")}
                  </Button>
                )}
              </div>
            </div>

            {warningsLoading ? (
              <TableSkeleton columns={6} />
            ) : warningsData && warningsData.warnings.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">{t("table.id")}</TableHead>
                        <TableHead>{t("table.user")}</TableHead>
                        <TableHead>{t("table.moderator")}</TableHead>
                        <TableHead>{t("table.reason")}</TableHead>
                        <TableHead>{t("table.date")}</TableHead>
                        <TableHead className="w-16" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {warningsData.warnings.map((w) => (
                        <TableRow key={w.id}>
                          <TableCell className="font-mono text-xs">#{w.id}</TableCell>
                          <TableCell className="font-mono text-xs">{w.userId}</TableCell>
                          <TableCell className="font-mono text-xs">{w.moderatorId}</TableCell>
                          <TableCell className="max-w-xs truncate">{w.reason}</TableCell>
                          <TableCell className="text-xs text-text-muted">
                            {new Date(w.createdAt).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteWarning(w.id)}
                              disabled={deleteWarning.isPending}
                              aria-label={t("common:actions.delete")}
                            >
                              <Icon name="delete" size={16} className="text-danger" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-sm text-text-muted">
                      {t("pagination.page", { page, total: totalPages, count: warningsData.total })}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page <= 1}
                      >
                        {t("pagination.previous")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page >= totalPages}
                      >
                        {t("pagination.next")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-4 py-12 text-center">
                <Icon name="warning" size={48} className="text-text-muted" />
                <div>
                  <p className="font-medium text-text">{t("noWarnings")}</p>
                  <p className="mt-1 text-sm text-text-muted">{t("noWarningsDesc", { defaultValue: "No warnings have been issued yet" })}</p>
                </div>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* Escalation Config */}
        <TabsContent value="escalation">
          <Card className="bg-surface-container p-6 glass-edge">
            <h2 className="mb-4 font-label text-lg font-semibold">{t("escalation.title")}</h2>
            <p className="mb-4 text-sm text-text-muted">
              {t("escalation.description")}
            </p>

            {punishmentsLoading ? (
              <TableSkeleton columns={4} />
            ) : !punishments ? (
              <LoadError error={punishmentsError} onRetry={() => void refetchPunishments()} />
            ) : punishments.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("escalation.threshold")}</TableHead>
                      <TableHead>{t("escalation.action")}</TableHead>
                      <TableHead>{t("escalation.duration")}</TableHead>
                      <TableHead className="w-16" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {punishments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{t("escalation.warnings", { count: p.threshold })}</TableCell>
                        <TableCell className="capitalize">{p.action}</TableCell>
                        <TableCell>
                          {p.action === "timeout" && p.duration
                            ? t("escalation.min", { count: Math.floor(p.duration / 60) })
                            : "\u2014"}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemovePunishment(p.id)}
                            disabled={removePunishment.isPending}
                            aria-label={t("common:actions.delete")}
                          >
                            <Icon name="delete" size={16} className="text-danger" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="mb-4 text-text-muted">{t("escalation.noRules")}</p>
            )}

            {punishments && (
              <>
                <Separator className="my-6" />

                <h4 className="mb-3 font-label text-sm font-semibold">{t("escalation.addRule")}</h4>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div>
                    <Label htmlFor="threshold">{t("escalation.threshold")}</Label>
                    <Input
                      id="threshold"
                      type="number"
                      min={1}
                      placeholder={t("escalation.thresholdPlaceholder")}
                      value={newThreshold}
                      onChange={(e) => {
                        setNewThreshold(e.target.value);
                        if (thresholdError) setThresholdError(null);
                      }}
                      className="w-24"
                      aria-invalid={thresholdError ? true : undefined}
                      aria-describedby={thresholdError ? "threshold-error" : undefined}
                    />
                    {thresholdError && (
                      <p id="threshold-error" className="mt-1 text-xs text-danger">
                        {thresholdError}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="action">{t("escalation.action")}</Label>
                    <Select value={newAction} onValueChange={setNewAction}>
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="timeout">{t("escalation.timeout")}</SelectItem>
                        <SelectItem value="kick">{t("escalation.kick")}</SelectItem>
                        <SelectItem value="ban">{t("escalation.ban")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {newAction === "timeout" && (
                    <div>
                      <Label htmlFor="duration">{t("escalation.durationLabel")}</Label>
                      <Input
                        id="duration"
                        type="number"
                        min={1}
                        placeholder={t("escalation.durationPlaceholder")}
                        value={newDuration}
                        onChange={(e) => setNewDuration(e.target.value)}
                        className="w-32"
                      />
                    </div>
                  )}
                  <Button
                    onClick={handleAddPunishment}
                    disabled={addPunishment.isPending}
                  >
                    {t("escalation.addButton")}
                  </Button>
                </div>
              </>
            )}
          </Card>
        </TabsContent>

        {/* Settings */}
        <TabsContent value="settings">
          <Card className="bg-surface-container p-6 glass-edge">
            <h2 className="mb-4 font-label text-lg font-semibold">{t("settings.title")}</h2>

            {settingsLoading ? (
              <FormSkeleton />
            ) : settings ? (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.dmOnWarn")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.dmOnWarnDesc")}
                    </p>
                  </div>
                  <Switch
                    checked={settings.dmOnWarn}
                    onCheckedChange={(checked) => handleToggleSetting("dmOnWarn", checked)}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.requireReason")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.requireReasonDesc")}
                    </p>
                  </div>
                  <Switch
                    checked={settings.reasonRequired}
                    onCheckedChange={(checked) => handleToggleSetting("reasonRequired", checked)}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.maxWarnings")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.maxWarningsDesc")}
                    </p>
                  </div>
                  <div>
                    <Input
                      type="number"
                      min={0}
                      value={settings.maxWarnings}
                      onChange={(e) => handleMaxWarningsChange(e.target.value)}
                      className="w-24"
                      aria-invalid={maxWarningsError ? true : undefined}
                      aria-describedby={maxWarningsError ? "max-warnings-error" : undefined}
                    />
                    {maxWarningsError && (
                      <p id="max-warnings-error" className="mt-1 text-xs text-danger">
                        {maxWarningsError}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <LoadError error={settingsError} onRetry={() => void refetchSettings()} />
            )}
          </Card>
        </TabsContent>
      </Tabs>
      {/* Delete Warning Confirmation */}
      <ConfirmDialog
        open={deleteConfirmId !== null}
        onOpenChange={(open) => { if (!open) setDeleteConfirmId(null); }}
        title={t("toast.warningRemoved")}
        description={t("confirmDelete")}
        confirmLabel={t("common:actions.delete", { defaultValue: "Delete" })}
        destructive
        onConfirm={confirmDeleteWarning}
      />

      {/* Remove Punishment Confirmation */}
      <ConfirmDialog
        open={removePunishmentConfirmId !== null}
        onOpenChange={(open) => { if (!open) setRemovePunishmentConfirmId(null); }}
        title={t("toast.thresholdRemoved")}
        description={t("confirmRemoveEscalation")}
        confirmLabel={t("common:actions.delete", { defaultValue: "Remove" })}
        destructive
        onConfirm={confirmRemovePunishment}
      />
    </div>
  );
}
