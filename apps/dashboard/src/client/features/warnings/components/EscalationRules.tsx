import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListTable } from "../../../shared/components/ListTable";
import { LoadError } from "../../../shared/components/LoadError";
import { ApiError } from "../../../shared/lib/client";
import type { WarnPunishment } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useAddPunishment, useRemovePunishment, useWarnPunishments } from "../hooks/useWarnings";

/** What the bot does by itself when someone reaches a number of warnings. */
export function EscalationRules({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["warnings", "moderation", "common"]);
  const { data: punishments, isLoading, error, refetch } = useWarnPunishments(guildId);
  const addPunishment = useAddPunishment(guildId);
  const removePunishment = useRemovePunishment(guildId);
  const [removingRule, setRemovingRule] = useState<WarnPunishment | null>(null);

  const [newThreshold, setNewThreshold] = useState("");
  const [newAction, setNewAction] = useState("timeout");
  const [newDuration, setNewDuration] = useState("");
  const [thresholdError, setThresholdError] = useState<string | null>(null);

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

  function confirmRemovePunishment() {
    if (!removingRule) return;
    removePunishment.mutate(removingRule.id, {
      onSuccess: () => toast.success(t("toast.thresholdRemoved")),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.removeFailed")),
    });
  }

  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-text-muted">{t("escalation.description")}</p>

      {isLoading ? (
        <TableSkeleton columns={4} />
      ) : !punishments ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : punishments.length > 0 ? (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("escalation.threshold")}</TableHead>
              <TableHead>{t("escalation.action")}</TableHead>
              <TableHead>{t("escalation.duration")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("common:actions.delete")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {punishments.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{t("escalation.warnings", { count: p.threshold })}</TableCell>
                <TableCell>{t(`escalation.${p.action}`, { defaultValue: p.action })}</TableCell>
                <TableCell>
                  {p.action === "timeout" && p.duration
                    ? t("escalation.min", { count: Math.floor(p.duration / 60) })
                    : "\u2014"}
                </TableCell>
                <TableCell className="text-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                    onClick={() => setRemovingRule(p)}
                    disabled={removePunishment.isPending}
                    aria-label={`${t("common:actions.delete")}: ${t("escalation.warnings", { count: p.threshold })}`}
                  >
                    <Icon name="delete" size={16} />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      ) : (
        <EmptyState icon="gavel" title={t("escalation.noRules")} />
      )}

      {punishments && (
        <div className="space-y-3 rounded-lg bg-surface-container p-5 glass-edge">
          <h2 className="text-sm font-semibold">{t("escalation.addRule")}</h2>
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
                <SelectTrigger id="action" className="w-32">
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
        </div>
      )}

      <ConfirmDialog
        open={removingRule !== null}
        onOpenChange={(open) => { if (!open) setRemovingRule(null); }}
        title={t("removeRuleTitle", { threshold: removingRule?.threshold })}
        description={t("moderation:deleteDialog.irreversible")}
        confirmLabel={t("common:actions.remove")}
        destructive
        onConfirm={confirmRemovePunishment}
      />
    </div>
  );
}
