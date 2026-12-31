import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatsCard } from "../../../shared/components/StatsCard";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { Icon } from "../../../shared/components/Icon";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Textarea } from "../../../shared/ui/textarea";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../shared/ui/dialog";
import {
  useModCases,
  useModCaseStats,
  useDeleteModCase,
  useUpdateModCase,
} from "../../../features/moderation/hooks/useModeration";
import { DeleteCaseDialog } from "../../../features/moderation/components/DeleteCaseDialog";
import { ModerationSettings } from "../../../features/moderation/components/ModerationSettings";
import { ApiError } from "../../../shared/lib/client";
import type { ModCase } from "../../../shared/lib/schemas";
import { Shield, Clock, Activity } from "lucide-react";

const ACTION_KEYS = ["ban", "tempban", "kick", "timeout", "softban", "warn", "note"] as const;

const ACTION_COLORS: Record<string, string> = {
  ban: "text-danger",
  tempban: "text-warning",
  kick: "text-warning",
  timeout: "text-warning",
  softban: "text-warning",
  warn: "text-warning",
  note: "text-text-muted",
};

export function ModerationPage() {
  const { t } = useTranslation("moderation");
  const { guildId } = useParams({ strict: false }) as { guildId: string };
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [editingCase, setEditingCase] = useState<ModCase | null>(null);
  const [editReason, setEditReason] = useState("");
  const [deletingCase, setDeletingCase] = useState<ModCase | null>(null);

  const {
    data: casesData,
    error: casesError,
    isFetching: casesFetching,
    refetch: refetchCases,
  } = useModCases(guildId, {
    page,
    limit: CASES_PER_PAGE,
    action: actionFilter || undefined,
    userId: userFilter || undefined,
  });
  const { data: stats, isError: statsFailed } = useModCaseStats(guildId);
  const deleteMutation = useDeleteModCase(guildId);
  const updateMutation = useUpdateModCase(guildId);

  const cases = casesData?.cases ?? [];
  const totalPages = Math.max(1, Math.ceil((casesData?.total ?? 0) / CASES_PER_PAGE));
  const casesForbidden = casesError instanceof ApiError && casesError.status === 403;

  // A total we could not load is unknown, never zero.
  const statValue = (value: number | undefined) => value ?? (statsFailed ? "\u2014" : "...");

  const handleDelete = (caseId: number) => {
    deleteMutation.mutate(caseId, {
      onSuccess: () => {
        toast.success(t("toast.caseDeleted", { defaultValue: "Case deleted" }));
      },
      onError: (err) => {
        if (err instanceof ApiError && err.status === 409) {
          toast.error(t("deleteDialog.blockedTitle", { id: caseId }), {
            description: t("deleteDialog.blockedDesc"),
          });
          return;
        }
        toast.error(err instanceof ApiError ? err.message : t("toast.deleteFailed", { defaultValue: "Failed to delete case" }));
      },
    });
  };

  const handleEditStart = (modCase: ModCase) => {
    setEditingCase(modCase);
    setEditReason(modCase.reason ?? "");
  };

  const handleEditSave = () => {
    if (editingCase) {
      updateMutation.mutate(
        { caseId: editingCase.id, reason: editReason },
        {
          onSuccess: () => {
            setEditingCase(null);
            toast.success(t("toast.caseUpdated", { defaultValue: "Case updated" }));
          },
          onError: (err) => {
            toast.error(err instanceof ApiError ? err.message : t("toast.updateFailed", { defaultValue: "Failed to update case" }));
          },
        },
      );
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard label={t("stats.totalCases")} value={statValue(stats?.total)} icon={Shield} accent="primary" />
        <StatsCard
          label={t("stats.activeTempbans")}
          value={statValue(stats?.activeTempbans)}
          icon={Clock}
          accent="warning"
        />
        <StatsCard
          label={t("stats.last24h")}
          value={statValue(stats?.last24h)}
          icon={Activity}
          accent="success"
        />
      </div>

      {/* Cases Table */}
      <div className="space-y-4">
        <h2 className="font-label text-lg font-semibold">{t("cases")}</h2>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" strokeWidth={1.5} />
            <Input
              type="text"
              placeholder={t("filter.userPlaceholder")}
              value={userFilter}
              onChange={(e) => {
                setUserFilter(e.target.value);
                setPage(1);
              }}
              className="w-auto ps-9 sm:w-64"
            />
          </div>
          <Select
            value={actionFilter}
            onValueChange={(value) => {
              setActionFilter(value === "all" ? "" : value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder={t("filter.allActions")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("filter.allActions")}</SelectItem>
              {ACTION_KEYS.map((key) => (
                <SelectItem key={key} value={key}>
                  {t(`actions.${key}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {casesError && (
          <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 p-4">
            {casesForbidden ? (
              <p>{t("loadError.noAccess")}</p>
            ) : (
              <>
                <div>
                  <p className="font-medium">{t("loadError.title")}</p>
                  <p className="mt-1 text-text-muted">{t("loadError.desc")}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void refetchCases()}
                  disabled={casesFetching}
                >
                  {t("common:actions.retry")}
                </Button>
              </>
            )}
          </Alert>
        )}

        {!casesData && !casesError && <TableSkeleton rows={CASES_PER_PAGE} columns={7} />}

        {/* Table */}
        {casesData && (
          <div className="overflow-x-auto rounded-lg border border-border glass-edge">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("table.id")}</TableHead>
                  <TableHead>{t("table.action")}</TableHead>
                  <TableHead>{t("table.target")}</TableHead>
                  <TableHead>{t("table.moderator")}</TableHead>
                  <TableHead>{t("table.reason")}</TableHead>
                  <TableHead>{t("table.date")}</TableHead>
                  <TableHead>{t("table.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cases.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <div className="flex flex-col items-center gap-4 py-12 text-center">
                        <Icon name="gavel" size={48} className="text-text-muted" />
                        <div>
                          <p className="font-medium text-text">{t("table.noCases")}</p>
                          <p className="mt-1 text-sm text-text-muted">{t("table.noCasesDesc", { defaultValue: "No moderation cases match your filters" })}</p>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  cases.map((modCase) => (
                    <TableRow key={modCase.id}>
                      <TableCell className="font-mono text-text-muted">#{modCase.id}</TableCell>
                      <TableCell>
                        <span className={`font-medium ${ACTION_COLORS[modCase.action] ?? "text-text"}`}>
                          {t(`actions.${modCase.action}`, { defaultValue: modCase.action })}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{modCase.targetId}</TableCell>
                      <TableCell className="font-mono text-xs">{modCase.moderatorId}</TableCell>
                      <TableCell className="max-w-48 truncate text-text-muted">
                        {modCase.reason ?? t("table.noReason")}
                      </TableCell>
                      <TableCell className="text-text-muted">
                        {new Date(modCase.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditStart(modCase)}
                            title={t("editReason")}
                            aria-label={t("editReason")}
                          >
                            <Icon name="edit" size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingCase(modCase)}
                            className="hover:text-danger"
                            title={t("deleteCase")}
                            aria-label={t("deleteCase")}
                          >
                            <Icon name="delete" size={16} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              {t("pagination.previous")}
            </Button>
            <span className="text-sm text-text-muted">
              {t("pagination.page", { page, total: totalPages })}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              {t("pagination.next")}
            </Button>
          </div>
        )}
      </div>

      {/* Edit Reason Dialog */}
      <Dialog open={!!editingCase} onOpenChange={(open) => !open && setEditingCase(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("editDialog.title", { id: editingCase?.id })}
            </DialogTitle>
          </DialogHeader>
          <Textarea
            value={editReason}
            onChange={(e) => setEditReason(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t("editDialog.placeholder")}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditingCase(null)}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              onClick={handleEditSave}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? t("editDialog.saving") : t("common:actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteCaseDialog
        modCase={deletingCase}
        onClose={() => setDeletingCase(null)}
        onConfirm={handleDelete}
      />

      {/* Settings */}
      <div className="space-y-4">
        <h2 className="font-label text-lg font-semibold">{t("settings.title")}</h2>
        <ModerationSettings guildId={guildId} />
      </div>
    </div>
  );
}
