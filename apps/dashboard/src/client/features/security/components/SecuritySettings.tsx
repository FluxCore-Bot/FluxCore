import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../permissions/hooks/usePermissions";
import { inRange, NumberRow } from "../../../shared/components/NumberRow";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsForm, SettingsSection } from "../../../shared/components/SettingsForm";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { useDraft } from "../../../shared/hooks/useDraft";
import { ApiError } from "../../../shared/lib/client";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { useUpdateAntiRaidConfig, type AntiRaidConfigData } from "../hooks/useAntiRaid";

const ACTIONS = ["kick", "ban", "timeout"];

export function SecuritySettings({ guildId, config }: { guildId: string; config: AntiRaidConfigData }) {
  const { t } = useTranslation(["security", "common", "settings"]);
  const canManage = usePermissions(guildId).can("security.config.manage");
  const updateConfig = useUpdateAntiRaidConfig(guildId);
  const { draft, set, reset, dirty } = useDraft({
    enabled: config.enabled,
    joinThreshold: config.joinThreshold,
    joinWindow: config.joinWindow,
    joinAction: config.joinAction,
    accountAgeMinDays: config.accountAgeMinDays,
    accountAgeAction: config.accountAgeAction,
    antiNukeEnabled: config.antiNukeEnabled,
    antiNukeThreshold: config.antiNukeThreshold,
    lockdownOnRaid: config.lockdownOnRaid,
    whitelistedRoleIds: config.whitelistedRoleIds,
    logChannelId: config.logChannelId ?? null,
  });
  if (!draft) return null;

  const save = () =>
    updateConfig.mutate(draft, {
      onSuccess: () => toast.success(t("toast.saved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
    });

  const actionSelect = (id: string, value: string, onChange: (value: string) => void) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ACTIONS.map((action) => (
          <SelectItem key={action} value={action}>
            {t(`joinRate.actions.${action}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <SettingsForm
      dirty={dirty}
      saving={updateConfig.isPending}
      invalid={
        !inRange(draft.joinThreshold, 2, 100) ||
        !inRange(draft.joinWindow, 1, 120) ||
        !inRange(draft.accountAgeMinDays, 0, 365) ||
        !inRange(draft.antiNukeThreshold, 1, 20)
      }
      readOnly={!canManage}
      onSave={save}
      onDiscard={reset}
    >
      <SettingsGroup>
        <SwitchRow
          id="security-enabled"
          label={t("antiRaid.title")}
          description={t("antiRaid.description")}
          checked={draft.enabled}
          onChange={(enabled) => set({ enabled })}
        />
        <SettingRow
          id="whitelist-roles"
          htmlFor="whitelist-roles"
          label={t("common:labels.roles")}
          description={t("lockdown.whitelistedRolesHint")}
        >
          <DiscordMultiSelect
            id="whitelist-roles"
            guildId={guildId}
            type="role"
            selectedIds={draft.whitelistedRoleIds}
            onChange={(whitelistedRoleIds) => set({ whitelistedRoleIds })}
          />
        </SettingRow>
        <SettingRow id="log-channel" htmlFor="log-channel" label={t("settings:actionSystem.logChannel")}>
          <DiscordSelect
            id="log-channel"
            guildId={guildId}
            type="text"
            value={draft.logChannelId}
            onValueChange={(logChannelId) => set({ logChannelId })}
            allowNone
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsSection title={t("joinRate.title")} description={t("joinRate.description")}>
        <SettingsGroup>
          <NumberRow
            id="join-threshold"
            label={t("joinRate.threshold")}
            description={t("joinRate.thresholdHint")}
            min={2}
            max={100}
            value={draft.joinThreshold}
            onChange={(joinThreshold) => set({ joinThreshold })}
          />
          <NumberRow
            id="join-window"
            label={t("joinRate.window")}
            description={t("joinRate.windowHint")}
            min={1}
            max={120}
            value={draft.joinWindow}
            onChange={(joinWindow) => set({ joinWindow })}
          />
          <SettingRow
            id="join-action"
            htmlFor="join-action"
            label={t("joinRate.action")}
            description={t("joinRate.actionHint")}
          >
            {actionSelect("join-action", draft.joinAction, (joinAction) => set({ joinAction }))}
          </SettingRow>
          <SwitchRow
            id="lockdown-on-raid"
            label={t("lockdown.title")}
            description={t("lockdown.description")}
            checked={draft.lockdownOnRaid}
            onChange={(lockdownOnRaid) => set({ lockdownOnRaid })}
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title={t("accountAge.title")} description={t("accountAge.description")}>
        <SettingsGroup>
          <NumberRow
            id="account-age-days"
            label={t("accountAge.minAge")}
            description={t("accountAge.minAgeHint")}
            min={0}
            max={365}
            value={draft.accountAgeMinDays}
            onChange={(accountAgeMinDays) => set({ accountAgeMinDays })}
          />
          <SettingRow id="account-age-action" htmlFor="account-age-action" label={t("accountAge.action")}>
            {actionSelect("account-age-action", draft.accountAgeAction, (accountAgeAction) => set({ accountAgeAction }))}
          </SettingRow>
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title={t("sections.antiNuke")}>
        <SettingsGroup>
          <SwitchRow
            id="anti-nuke"
            label={t("antiNuke.title")}
            description={t("antiNuke.description")}
            checked={draft.antiNukeEnabled}
            onChange={(antiNukeEnabled) => set({ antiNukeEnabled })}
          />
          <NumberRow
            id="nuke-threshold"
            label={t("antiNuke.threshold")}
            description={t("antiNuke.thresholdHint")}
            min={1}
            max={20}
            value={draft.antiNukeThreshold}
            onChange={(antiNukeThreshold) => set({ antiNukeThreshold })}
          />
        </SettingsGroup>
      </SettingsSection>
    </SettingsForm>
  );
}
