import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Icon } from "../../../shared/components/Icon";
import { useChannels } from "../../../shared/hooks/useChannels";
import { ApiError } from "../../../shared/lib/client";
import type { ModSettings } from "../../../shared/lib/schemas";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Label } from "../../../shared/ui/label";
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
  // Deleted in Discord since it was picked: nothing can be posted there.
  const missing =
    settings.modLogChannelId !== null &&
    channels !== undefined &&
    !channels.some((c) => c.id === settings.modLogChannelId);

  const save = (change: Partial<Omit<ModSettings, "guildId">>) =>
    updateSettings.mutate(change, {
      onSuccess: () => toast.success(t("settings:actionSystem.saved")),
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
          <Label htmlFor="mod-log-channel" className="mb-2 font-body text-base font-medium text-text">
            {t("settings.modLogChannel")}
          </Label>
          <p id="mod-log-desc" className="mb-3 text-sm text-text-muted">
            {t("settings.modLogChannelDesc")}
          </p>
          <DiscordSelect
            id="mod-log-channel"
            guildId={guildId}
            type="text"
            value={settings.modLogChannelId}
            onValueChange={(modLogChannelId) => save({ modLogChannelId })}
            placeholder={t("common:form.selectChannel")}
            allowNone
            noneLabel={t("common:labels.none")}
            describedBy={missing ? "mod-log-missing" : "mod-log-desc"}
            invalid={missing}
            className="sm:w-64"
          />
          {missing && (
            <p id="mod-log-missing" className="mt-2 text-sm text-danger">
              {t("settings.channelMissing")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
