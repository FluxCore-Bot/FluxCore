import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { LoadError } from "../../../shared/components/LoadError";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { ApiError } from "../../../shared/lib/client";
import type { SuggestionSettings as Settings } from "../../../shared/lib/schemas";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { FormSkeleton } from "../../../shared/ui/skeletons";
import { useSuggestionSettings, useUpdateSuggestionSettings } from "../hooks/useSuggestions";

export function SuggestionSettings({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["suggestions", "common"]);
  const { data: settings, isLoading, error, refetch } = useSuggestionSettings(guildId);
  const updateSettings = useUpdateSuggestionSettings(guildId);

  if (isLoading) return <FormSkeleton />;
  if (!settings) return <LoadError error={error} onRetry={() => void refetch()} />;

  const save = (change: Partial<Omit<Settings, "guildId">>) =>
    updateSettings.mutate(change, {
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.settingsFailed")),
    });

  return (
    <SettingsGroup>
      <SwitchRow
        id="suggestions-enabled"
        label={t("common:actions.enable")}
        checked={settings.enabled}
        onChange={(enabled) => save({ enabled })}
      />
      <SettingRow
        id="suggestions-channel"
        htmlFor="suggestions-channel"
        label={t("settings.channel")}
        description={t("settings.channelDesc")}
      >
        <DiscordSelect
          id="suggestions-channel"
          describedBy="suggestions-channel-desc"
          guildId={guildId}
          type="text"
          value={settings.channelId ?? null}
          onValueChange={(channelId) => save({ channelId })}
          allowNone
        />
      </SettingRow>
      <SwitchRow
        id="suggestions-dm"
        label={t("settings.dmOnStatusChange")}
        description={t("settings.dmOnStatusChangeDesc")}
        checked={settings.dmOnStatusChange}
        onChange={(dmOnStatusChange) => save({ dmOnStatusChange })}
      />
      <SwitchRow
        id="suggestions-thread"
        label={t("settings.autoThread")}
        description={t("settings.autoThreadDesc")}
        checked={settings.autoThread}
        onChange={(autoThread) => save({ autoThread })}
      />
      <SwitchRow
        id="suggestions-anonymous"
        label={t("settings.anonymousMode")}
        description={t("settings.anonymousModeDesc")}
        checked={settings.anonymousMode}
        onChange={(anonymousMode) => save({ anonymousMode })}
      />
    </SettingsGroup>
  );
}
