import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { LoadError } from "../../../shared/components/LoadError";
import { inRange, NumberRow } from "../../../shared/components/NumberRow";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsForm } from "../../../shared/components/SettingsForm";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { useDraft } from "../../../shared/hooks/useDraft";
import { ApiError } from "../../../shared/lib/client";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import { FormSkeleton } from "../../../shared/ui/skeletons";
import { useStarboardSettings, useUpdateStarboardSettings } from "../hooks/useStarboard";

export function StarboardSettings({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["starboard", "common"]);
  const { data: settings, isLoading, error, refetch } = useStarboardSettings(guildId);
  const updateSettings = useUpdateStarboardSettings(guildId);
  const { draft, set, reset, dirty } = useDraft(
    settings && {
      enabled: settings.enabled,
      channelId: settings.channelId ?? null,
      emoji: settings.emoji,
      threshold: settings.threshold,
      selfStar: settings.selfStar,
      ignoredChannels: settings.ignoredChannels,
      nsfwHandling: settings.nsfwHandling,
    },
  );

  if (isLoading) return <FormSkeleton />;
  if (!draft) return <LoadError error={error} onRetry={() => void refetch()} />;

  const save = () =>
    updateSettings.mutate(draft, {
      onSuccess: () => toast.success(t("toast.saved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
    });
  const noEmoji = draft.emoji.trim() === "";

  return (
    <SettingsForm
      dirty={dirty}
      saving={updateSettings.isPending}
      invalid={!inRange(draft.threshold, 1, 100) || noEmoji}
      onSave={save}
      onDiscard={reset}
    >
      <SettingsGroup>
        <SwitchRow
          id="starboard-enabled"
          label={t("title")}
          description={t("subtitle")}
          checked={draft.enabled}
          onChange={(enabled) => set({ enabled })}
        />
        <SettingRow
          id="starboard-channel"
          htmlFor="starboard-channel"
          label={t("settings.channelId")}
          description={t("settings.channelIdDesc")}
        >
          <DiscordSelect
            id="starboard-channel"
            describedBy="starboard-channel-desc"
            guildId={guildId}
            type="text"
            value={draft.channelId}
            onValueChange={(channelId) => set({ channelId })}
            allowNone
          />
        </SettingRow>
        <SettingRow
          id="starboard-emoji"
          htmlFor="starboard-emoji"
          label={t("settings.starEmoji")}
          description={t("settings.starEmojiDesc")}
          error={noEmoji ? t("common:form.fieldRequired", { field: t("settings.starEmoji") }) : undefined}
        >
          <Input
            id="starboard-emoji"
            aria-describedby={noEmoji ? "starboard-emoji-error" : "starboard-emoji-desc"}
            aria-invalid={noEmoji}
            value={draft.emoji}
            onChange={(e) => set({ emoji: e.target.value })}
          />
        </SettingRow>
        <NumberRow
          id="starboard-threshold"
          label={t("settings.threshold")}
          description={t("settings.thresholdDesc")}
          min={1}
          max={100}
          value={draft.threshold}
          onChange={(threshold) => set({ threshold })}
        />
        <SwitchRow
          id="starboard-self"
          label={t("settings.selfStar")}
          description={t("settings.selfStarDesc")}
          checked={draft.selfStar}
          onChange={(selfStar) => set({ selfStar })}
        />
        <SwitchRow
          id="starboard-nsfw"
          label={t("settings.nsfwAllowed")}
          description={t("settings.nsfwAllowedDesc")}
          checked={draft.nsfwHandling === "separate"}
          onChange={(allowed) => set({ nsfwHandling: allowed ? "separate" : "ignore" })}
        />
        <SettingRow
          id="starboard-ignored"
          htmlFor="starboard-ignored"
          label={t("settings.ignoredChannels")}
          description={t("settings.ignoredChannelsDesc")}
        >
          <DiscordMultiSelect
            id="starboard-ignored"
            guildId={guildId}
            type="text"
            selectedIds={draft.ignoredChannels}
            onChange={(ignoredChannels) => set({ ignoredChannels })}
          />
        </SettingRow>
      </SettingsGroup>
    </SettingsForm>
  );
}
