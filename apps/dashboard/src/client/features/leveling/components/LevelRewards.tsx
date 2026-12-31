import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RoleName } from "../../../shared/components/ChannelName";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListTable } from "../../../shared/components/ListTable";
import { LoadError } from "../../../shared/components/LoadError";
import { ApiError } from "../../../shared/lib/client";
import type { LevelReward } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useAddLevelReward, useLevelRewards, useRemoveLevelReward } from "../hooks/useLeveling";

/** Roles the bot hands out when someone reaches a level. */
export function LevelRewards({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["leveling", "common"]);
  const { data: rewards, isLoading, error, refetch } = useLevelRewards(guildId);
  const addReward = useAddLevelReward(guildId);
  const removeReward = useRemoveLevelReward(guildId);
  const [level, setLevel] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [removing, setRemoving] = useState<LevelReward | null>(null);

  function handleAdd() {
    const parsed = Number(level);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      toast.error(t("toast.levelValidation"));
      return;
    }
    if (!role) {
      toast.error(t("common:form.fieldRequired", { field: t("common:labels.role") }));
      return;
    }
    addReward.mutate(
      { level: parsed, roleId: role },
      {
        onSuccess: () => {
          toast.success(t("toast.rewardAdded"));
          setLevel("");
          setRole(null);
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.rewardAddFailed")),
      },
    );
  }

  function confirmRemove() {
    if (!removing) return;
    removeReward.mutate(removing.id, {
      onSuccess: () => toast.success(t("toast.rewardRemoved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.rewardRemoveFailed")),
    });
  }

  if (isLoading) return <TableSkeleton columns={3} />;
  if (!rewards) return <LoadError error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-text-muted">{t("roleRewards.description")}</p>
      {rewards.length === 0 ? (
        <EmptyState icon="star" title={t("roleRewards.noRewards")} />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("roleRewards.level")}</TableHead>
              <TableHead>{t("common:labels.role")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("common:actions.remove")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rewards.map((reward) => (
              <TableRow key={reward.id}>
                <TableCell className="font-semibold">{t("roleRewards.levelPrefix", { level: reward.level })}</TableCell>
                <TableCell>
                  <RoleName guildId={guildId} id={reward.roleId} />
                </TableCell>
                <TableCell className="text-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                    onClick={() => setRemoving(reward)}
                    disabled={removeReward.isPending}
                    title={t("common:actions.remove")}
                    aria-label={`${t("common:actions.remove")}: ${t("roleRewards.levelPrefix", { level: reward.level })}`}
                  >
                    <Icon name="delete" size={16} />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <div className="space-y-3 rounded-lg bg-surface-container p-5 glass-edge">
        <h2 className="text-sm font-semibold">{t("roleRewards.addRewardTitle")}</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <Label htmlFor="reward-level">{t("roleRewards.level")}</Label>
            <Input
              id="reward-level"
              type="number"
              min={1}
              max={100}
              placeholder={t("roleRewards.levelPlaceholder")}
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-24"
            />
          </div>
          <div className="sm:w-56">
            <Label htmlFor="reward-role">{t("common:labels.role")}</Label>
            <DiscordSelect id="reward-role" guildId={guildId} type="role" value={role} onValueChange={setRole} />
          </div>
          <Button onClick={handleAdd} disabled={addReward.isPending}>
            {t("roleRewards.addReward")}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => { if (!open) setRemoving(null); }}
        title={t("common:actions.remove")}
        description={t("confirmRemoveReward")}
        confirmLabel={t("common:actions.remove")}
        destructive
        onConfirm={confirmRemove}
      />
    </div>
  );
}
