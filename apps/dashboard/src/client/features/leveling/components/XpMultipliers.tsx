import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ChannelName, RoleName } from "../../../shared/components/ChannelName";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListTable } from "../../../shared/components/ListTable";
import { LoadError } from "../../../shared/components/LoadError";
import { ApiError } from "../../../shared/lib/client";
import { Button } from "../../../shared/ui/button";
import { DiscordSelect } from "../../../shared/ui/discord-select";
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
import { useLevelSettings, useUpdateLevelSettings } from "../hooks/useLeveling";

const KINDS = ["channels", "roles"] as const;
type Kind = (typeof KINDS)[number];
const KIND_LABELS: Record<Kind, string> = {
  channels: "multipliers.typeChannel",
  roles: "multipliers.typeRole",
};

/** Channels and roles that earn more, or less, than the usual XP. */
export function XpMultipliers({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["leveling", "common"]);
  const { data: settings, isLoading, error, refetch } = useLevelSettings(guildId);
  const updateSettings = useUpdateLevelSettings(guildId);
  const [kind, setKind] = useState<Kind>("channels");
  const [id, setId] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [removing, setRemoving] = useState<{ kind: Kind; id: string } | null>(null);

  if (isLoading) return <TableSkeleton columns={4} />;
  if (!settings) return <LoadError error={error} onRetry={() => void refetch()} />;

  const current = settings.xpMultipliers ?? {};
  const rows = KINDS.flatMap((k) => Object.entries(current[k] ?? {}).map(([key, times]) => ({ kind: k, id: key, times })));

  function handleAdd() {
    const times = Number(value);
    if (!id || value === "") {
      toast.error(t("toast.multiplierIdRequired"));
      return;
    }
    if (!(times > 0 && times <= 10)) {
      toast.error(t("toast.multiplierRange"));
      return;
    }
    updateSettings.mutate(
      { xpMultipliers: { ...current, [kind]: { ...current[kind], [id]: times } } },
      {
        onSuccess: () => {
          toast.success(t("toast.multiplierAdded"));
          setId(null);
          setValue("");
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.multiplierAddFailed")),
      },
    );
  }

  function confirmRemove() {
    if (!removing) return;
    const group = { ...current[removing.kind] };
    delete group[removing.id];
    updateSettings.mutate(
      { xpMultipliers: { ...current, [removing.kind]: group } },
      {
        onSuccess: () => toast.success(t("toast.multiplierRemoved")),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.multiplierRemoveFailed")),
      },
    );
  }

  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-text-muted">{t("multipliers.description")}</p>
      {rows.length === 0 ? (
        <EmptyState icon="trending_up" title={t("multipliers.noMultipliers")} />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("multipliers.type")}</TableHead>
              <TableHead>{t("common:labels.name")}</TableHead>
              <TableHead>{t("multipliers.multiplier")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("common:actions.remove")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.kind}:${row.id}`}>
                <TableCell className="text-text-muted">{t(KIND_LABELS[row.kind])}</TableCell>
                <TableCell>
                  {row.kind === "channels" ? (
                    <ChannelName guildId={guildId} id={row.id} />
                  ) : (
                    <RoleName guildId={guildId} id={row.id} />
                  )}
                </TableCell>
                <TableCell className="tabular-nums">{t("multipliers.multiplierSuffix", { value: row.times })}</TableCell>
                <TableCell className="text-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                    onClick={() => setRemoving(row)}
                    disabled={updateSettings.isPending}
                    title={t("common:actions.remove")}
                    aria-label={t("common:actions.remove")}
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
        <h2 className="text-sm font-semibold">{t("multipliers.addTitle")}</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-36">
            <Label htmlFor="multiplier-kind">{t("multipliers.type")}</Label>
            <Select
              value={kind}
              onValueChange={(next) => {
                setKind(next === "roles" ? "roles" : "channels");
                // A channel is not a role.
                setId(null);
              }}
            >
              <SelectTrigger id="multiplier-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(KIND_LABELS[k])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:w-56">
            <Label htmlFor="multiplier-id">{t(KIND_LABELS[kind])}</Label>
            <DiscordSelect
              id="multiplier-id"
              guildId={guildId}
              type={kind === "channels" ? "text" : "role"}
              value={id}
              onValueChange={setId}
            />
          </div>
          <div>
            <Label htmlFor="multiplier-value">{t("multipliers.value")}</Label>
            <Input
              id="multiplier-value"
              type="number"
              min={0.1}
              max={10}
              step={0.1}
              placeholder={t("multipliers.valuePlaceholder")}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-24"
            />
          </div>
          <Button onClick={handleAdd} disabled={updateSettings.isPending}>
            {t("multipliers.add")}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => { if (!open) setRemoving(null); }}
        title={t("common:actions.remove")}
        description={t("confirmRemoveMultiplier")}
        confirmLabel={t("common:actions.remove")}
        destructive
        onConfirm={confirmRemove}
      />
    </div>
  );
}
