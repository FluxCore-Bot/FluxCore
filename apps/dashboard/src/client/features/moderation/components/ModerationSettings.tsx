import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Icon } from "../../../shared/components/Icon";
import { useChannels } from "../../../shared/hooks/useChannels";
import { ApiError } from "../../../shared/lib/client";
import type { ModSettings } from "../../../shared/lib/schemas";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Skeleton } from "../../../shared/ui/skeleton";
import { Switch } from "../../../shared/ui/switch";
import { useModSettings, useUpdateModSettings } from "../hooks/useModeration";

/**
 * Moderation settings. Controls render only once the real values are known:
 * falling back to defaults would show staff settings that are not the server's.
 */
export function ModerationSettings({ guildId }: { guildId: string }) {
  const { t } = useTranslation("moderation");
  const { data: settings, error, isFetching, refetch } = useModSettings(guildId);

  if (settings) return <SettingsForm guildId={guildId} settings={settings} />;

  if (error instanceof ApiError && error.status === 403) {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-surface-container p-6 text-sm text-text-muted glass-edge">
        <Icon name="lock" size={20} className="shrink-0" />
        <p>{t("settings.noAccess")}</p>
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p>{t("settings.loadFailed")}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          {t("common:actions.retry")}
        </Button>
      </Alert>
    );
  }

  return (
    <div className="space-y-6 rounded-lg bg-surface-container p-6 glass-edge">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-9 w-full sm:w-64" />
    </div>
  );
}

function SettingsForm({ guildId, settings }: { guildId: string; settings: ModSettings }) {
  const { t } = useTranslation("moderation");
  const { data: channels } = useChannels(guildId);
  const updateSettings = useUpdateModSettings(guildId);
  const textChannels = channels?.filter((c) => c.type === 0) ?? [];

  const save = (change: Partial<Omit<ModSettings, "guildId">>) =>
    updateSettings.mutate(change, {
      onError: () => toast.error(t("toast.settingFailed")),
    });

  return (
    <div className="rounded-lg bg-surface-container p-6 glass-edge">
      <div className="space-y-6">
        {/* DM on Punishment */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p id="mod-dm-label" className="font-medium">{t("settings.dmOnPunishment")}</p>
            <p id="mod-dm-desc" className="text-sm text-text-muted">
              {t("settings.dmOnPunishmentDesc")}
            </p>
          </div>
          <Switch
            aria-labelledby="mod-dm-label"
            aria-describedby="mod-dm-desc"
            checked={settings.dmOnPunishment}
            onCheckedChange={(checked) => save({ dmOnPunishment: checked })}
          />
        </div>

        {/* Mod Log Channel */}
        <div>
          <p id="mod-log-label" className="mb-2 font-medium">{t("settings.modLogChannel")}</p>
          <p id="mod-log-desc" className="mb-3 text-sm text-text-muted">
            {t("settings.modLogChannelDesc")}
          </p>
          <Select
            value={settings.modLogChannelId ?? "none"}
            onValueChange={(value) => save({ modLogChannelId: value === "none" ? null : value })}
          >
            <SelectTrigger
              aria-labelledby="mod-log-label"
              aria-describedby="mod-log-desc"
              className="w-full sm:w-64"
            >
              <SelectValue placeholder={t("common:labels.none")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("common:labels.none")}</SelectItem>
              {textChannels.map((ch) => (
                <SelectItem key={ch.id} value={ch.id}>
                  #{ch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
