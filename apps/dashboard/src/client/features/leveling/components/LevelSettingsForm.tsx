import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { LoadError } from "../../../shared/components/LoadError";
import { inRange, NumberRow } from "../../../shared/components/NumberRow";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsForm, SettingsSection } from "../../../shared/components/SettingsForm";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { useDraft } from "../../../shared/hooks/useDraft";
import { ApiError } from "../../../shared/lib/client";
import type { LevelSettings } from "../../../shared/lib/schemas";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { FormSkeleton } from "../../../shared/ui/skeletons";
import {
  DiscordMessagePreview,
  levelingVariables,
  usePreviewContext,
  VariableBrowser,
  VariableEditor,
} from "../../../shared/ui/variable-field";
import { useLevelSettings, useUpdateLevelSettings } from "../hooks/useLeveling";

/** Everything but the multipliers, which are a list of their own. */
const toForm = (settings: LevelSettings) => ({
  enabled: settings.enabled,
  xpPerMessage: settings.xpPerMessage,
  xpCooldownSeconds: settings.xpCooldownSeconds,
  voiceXpEnabled: settings.voiceXpEnabled,
  voiceXpPerMinute: settings.voiceXpPerMinute,
  announceEnabled: settings.announceEnabled,
  announceChannel: settings.announceChannel,
  announceMessage: settings.announceMessage,
  noXpChannels: settings.noXpChannels,
  noXpRoles: settings.noXpRoles,
});

export function LevelSettingsForm({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["leveling", "common"]);
  const { data: settings, isLoading, error, refetch } = useLevelSettings(guildId);
  const updateSettings = useUpdateLevelSettings(guildId);
  const real = usePreviewContext(guildId);
  const { draft, set, reset, dirty } = useDraft(settings && toForm(settings));
  // "A specific channel" was chosen, but not yet which one.
  const [pickingChannel, setPickingChannel] = useState(false);

  if (isLoading) return <FormSkeleton rows={6} />;
  if (!draft) return <LoadError error={error} onRetry={() => void refetch()} />;

  const channelId = draft.announceChannel && draft.announceChannel !== "dm" ? draft.announceChannel : null;
  const destination = channelId || pickingChannel ? "channel" : draft.announceChannel === "dm" ? "dm" : "same";

  const noMessage = draft.announceMessage.trim() === "";

  const save = () =>
    updateSettings.mutate(draft, {
      onSuccess: () => toast.success(t("toast.saved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
    });

  return (
    <SettingsForm
      dirty={dirty || pickingChannel}
      saving={updateSettings.isPending}
      invalid={
        !inRange(draft.xpPerMessage, 1, 1000) ||
        !inRange(draft.xpCooldownSeconds, 0, 3600) ||
        !inRange(draft.voiceXpPerMinute, 0, 100) ||
        pickingChannel ||
        noMessage
      }
      onSave={save}
      onDiscard={() => {
        setPickingChannel(false);
        reset();
      }}
    >
      <SettingsGroup>
        <SwitchRow
          id="leveling-enabled"
          label={t("settings.enabled")}
          description={t("settings.enabledDesc")}
          checked={draft.enabled}
          onChange={(enabled) => set({ enabled })}
        />
        <NumberRow
          id="xp-per-message"
          label={t("settings.xpPerMessage")}
          description={t("settings.xpPerMessageDesc")}
          min={1}
          max={1000}
          value={draft.xpPerMessage}
          onChange={(xpPerMessage) => set({ xpPerMessage })}
        />
        <NumberRow
          id="xp-cooldown"
          label={t("settings.xpCooldown")}
          description={t("settings.xpCooldownDesc")}
          min={0}
          max={3600}
          value={draft.xpCooldownSeconds}
          onChange={(xpCooldownSeconds) => set({ xpCooldownSeconds })}
        />
        <SwitchRow
          id="voice-xp"
          label={t("settings.voiceXpEnabled")}
          description={t("settings.voiceXpEnabledDesc")}
          checked={draft.voiceXpEnabled}
          onChange={(voiceXpEnabled) => set({ voiceXpEnabled })}
        />
        {draft.voiceXpEnabled && (
          <NumberRow
            id="voice-xp-per-minute"
            label={t("settings.voiceXpPerMinute")}
            description={t("settings.voiceXpPerMinuteDesc")}
            min={0}
            max={100}
            value={draft.voiceXpPerMinute}
            onChange={(voiceXpPerMinute) => set({ voiceXpPerMinute })}
          />
        )}
      </SettingsGroup>

      <SettingsSection title={t("settings.levelUpAnnouncements")}>
        <SettingsGroup>
          <SwitchRow
            id="announce-enabled"
            label={t("common:actions.enable")}
            description={t("settings.levelUpAnnouncementsDesc")}
            checked={draft.announceEnabled}
            onChange={(announceEnabled) => set({ announceEnabled })}
          />
          {draft.announceEnabled && (
            <>
              <SettingRow id="announce-destination" htmlFor="announce-destination" label={t("settings.announceDest")}>
                <Select
                  value={destination}
                  onValueChange={(value) => {
                    setPickingChannel(value === "channel" && !channelId);
                    if (value === "same") set({ announceChannel: null });
                    if (value === "dm") set({ announceChannel: "dm" });
                  }}
                >
                  <SelectTrigger id="announce-destination">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="same">{t("settings.announceDestSameChannel")}</SelectItem>
                    <SelectItem value="dm">{t("settings.announceDestDM")}</SelectItem>
                    <SelectItem value="channel">{t("settings.announceDestChannel")}</SelectItem>
                  </SelectContent>
                </Select>
              </SettingRow>
              {destination === "channel" && (
                <SettingRow id="announce-channel" htmlFor="announce-channel" label={t("common:labels.channel")}>
                  <DiscordSelect
                    id="announce-channel"
                    guildId={guildId}
                    type="text"
                    value={channelId}
                    onValueChange={(id) => {
                      if (!id) return;
                      setPickingChannel(false);
                      set({ announceChannel: id });
                    }}
                  />
                </SettingRow>
              )}
              <SettingRow
                id="announce-message"
                htmlFor="announce-message"
                label={t("settings.announceMessage")}
                error={
                  noMessage ? t("common:form.fieldRequired", { field: t("settings.announceMessage") }) : undefined
                }
                layout="wide"
              >
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-2">
                    <VariableEditor
                      id="announce-message"
                      multiline
                      maxLength={500}
                      value={draft.announceMessage}
                      onChange={(announceMessage) => set({ announceMessage })}
                      variables={levelingVariables}
                      placeholder={t("settings.announceMessagePlaceholder")}
                    />
                    <VariableBrowser
                      variables={levelingVariables}
                      onInsert={(token) => set({ announceMessage: draft.announceMessage + token })}
                    />
                  </div>
                  <DiscordMessagePreview variables={levelingVariables} real={real} content={draft.announceMessage} />
                </div>
              </SettingRow>
            </>
          )}
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title={t("exclusions.title")} description={t("exclusions.description")}>
        <SettingsGroup>
          <SettingRow id="no-xp-channels" htmlFor="no-xp-channels" label={t("common:labels.channels")}>
            <DiscordMultiSelect
              id="no-xp-channels"
              guildId={guildId}
              type="text"
              selectedIds={draft.noXpChannels}
              onChange={(noXpChannels) => set({ noXpChannels })}
            />
          </SettingRow>
          <SettingRow id="no-xp-roles" htmlFor="no-xp-roles" label={t("common:labels.roles")}>
            <DiscordMultiSelect
              id="no-xp-roles"
              guildId={guildId}
              type="role"
              selectedIds={draft.noXpRoles}
              onChange={(noXpRoles) => set({ noXpRoles })}
            />
          </SettingRow>
        </SettingsGroup>
      </SettingsSection>
    </SettingsForm>
  );
}
