import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { LoadError } from "../../../shared/components/LoadError";
import { SettingsGroup } from "../../../shared/components/SettingRow";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { ApiError } from "../../../shared/lib/client";
import { FormSkeleton } from "../../../shared/ui/skeletons";
import { useUpdateWarnSettings, useWarnSettings } from "../hooks/useWarnings";

export function WarningSettings({ guildId }: { guildId: string }) {
  const { t } = useTranslation("warnings");
  const { data: settings, isLoading, error, refetch } = useWarnSettings(guildId);
  const updateSettings = useUpdateWarnSettings(guildId);

  if (isLoading) return <FormSkeleton />;
  if (!settings) return <LoadError error={error} onRetry={() => void refetch()} />;

  const save = (change: { dmOnWarn?: boolean; reasonRequired?: boolean }) =>
    updateSettings.mutate(change, {
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.settingFailed")),
    });

  return (
    <SettingsGroup>
      <SwitchRow
        id="warn-dm"
        label={t("settings.dmOnWarn")}
        description={t("settings.dmOnWarnDesc")}
        checked={settings.dmOnWarn}
        onChange={(dmOnWarn) => save({ dmOnWarn })}
      />
      <SwitchRow
        id="warn-reason"
        label={t("settings.requireReason")}
        description={t("settings.requireReasonDesc")}
        checked={settings.reasonRequired}
        onChange={(reasonRequired) => save({ reasonRequired })}
      />
    </SettingsGroup>
  );
}
