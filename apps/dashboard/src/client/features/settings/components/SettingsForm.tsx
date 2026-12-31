import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { toast } from "sonner";
import { inRange, NumberRow } from "../../../shared/components/NumberRow";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsForm as Form } from "../../../shared/components/SettingsForm";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { useDraft } from "../../../shared/hooks/useDraft";
import { ApiError } from "../../../shared/lib/client";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { FormSkeleton } from "../../../shared/ui/skeletons";
import { useSettings, useUpdateSettings } from "../hooks/useSettings";

export function SettingsForm() {
  const { t } = useTranslation(["settings", "common"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: settings } = useSettings(guildId);
  const updateSettings = useUpdateSettings(guildId);
  const { draft, set, reset, dirty } = useDraft(
    settings && {
      maxRules: settings.maxRules,
      globalEnabled: settings.globalEnabled,
      logChannelId: settings.logChannelId,
    },
  );

  // Never offer a form of defaults: saving it would overwrite the real settings.
  if (!draft) return <FormSkeleton />;

  const save = () =>
    updateSettings.mutate(draft, {
      onSuccess: () => toast.success(t("actionSystem.saved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("common:accessibility.error")),
    });

  return (
    <Form
      dirty={dirty}
      saving={updateSettings.isPending}
      invalid={!inRange(draft.maxRules, 1, 100)}
      onSave={save}
      onDiscard={reset}
    >
      <SettingsGroup>
        <SwitchRow
          id="settings-global-enable"
          label={t("actionSystem.globalEnable")}
          checked={draft.globalEnabled}
          onChange={(globalEnabled) => set({ globalEnabled })}
        />
        <NumberRow
          id="maxRules"
          label={t("actionSystem.maxRules")}
          min={1}
          max={100}
          value={draft.maxRules}
          onChange={(maxRules) => set({ maxRules })}
        />
        <SettingRow
          id="settings-log-channel"
          htmlFor="settings-log-channel"
          label={t("actionSystem.logChannel")}
          description={t("actionSystem.logChannelDesc")}
        >
          <DiscordSelect
            id="settings-log-channel"
            guildId={guildId}
            type="text"
            value={draft.logChannelId}
            onValueChange={(logChannelId) => set({ logChannelId })}
            allowNone
            noneLabel={t("actionSystem.noLogChannel")}
            placeholder={t("actionSystem.noLogChannel")}
            describedBy="settings-log-channel-desc"
          />
        </SettingRow>
      </SettingsGroup>
    </Form>
  );
}
