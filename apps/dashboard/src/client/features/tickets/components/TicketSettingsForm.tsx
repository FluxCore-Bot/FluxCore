import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { inRange, NumberRow } from "../../../shared/components/NumberRow";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsForm } from "../../../shared/components/SettingsForm";
import { useDraft } from "../../../shared/hooks/useDraft";
import { ApiError } from "../../../shared/lib/client";
import type { TicketSettingsItem } from "../../../shared/lib/schemas";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import { useUpdateTicketSettings } from "../hooks/useTickets";

function toForm(settings: TicketSettingsItem) {
  return {
    staffRoleIds: settings.staffRoleIds,
    transcriptChannelId: settings.transcriptChannelId,
    maxOpenPerUser: settings.maxOpenPerUser,
    autoCloseHours: settings.autoCloseHours,
    namingFormat: settings.namingFormat,
  };
}

/** Every ticket setting in one form with one Save, so no edit can be lost to another. */
export function TicketSettingsForm({
  guildId,
  settings,
}: {
  guildId: string;
  settings: TicketSettingsItem;
}) {
  const { t } = useTranslation(["tickets", "common"]);
  const { draft: form, set, reset, dirty } = useDraft(toForm(settings));
  const update = useUpdateTicketSettings(guildId);
  if (!form) return null;

  const save = () =>
    update.mutate(form, {
      onSuccess: () => toast.success(t("toast.settingsSaved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.settingsFailed")),
    });

  return (
    <SettingsForm
      dirty={dirty}
      saving={update.isPending}
      invalid={
        !inRange(form.maxOpenPerUser, 1, 25) || !inRange(form.autoCloseHours, 0, 720) || form.namingFormat.trim() === ""
      }
      onSave={save}
      onDiscard={reset}
    >
      <SettingsGroup>
        <SettingRow
          id="staff-roles"
          htmlFor="staff-roles"
          label={t("settings.staffRolesPlaceholder")}
          description={t("settings.staffRolesDesc")}
        >
          <DiscordMultiSelect
            id="staff-roles"
            guildId={guildId}
            type="role"
            selectedIds={form.staffRoleIds}
            onChange={(staffRoleIds) => set({ staffRoleIds })}
            placeholder={t("settings.staffRolesPlaceholder")}
          />
        </SettingRow>
        <SettingRow
          id="transcript-channel"
          htmlFor="transcript-channel"
          label={t("settings.transcriptChannel")}
          description={t("settings.transcriptChannelDesc")}
        >
          <DiscordSelect
            id="transcript-channel"
            describedBy="transcript-channel-desc"
            guildId={guildId}
            type="text"
            value={form.transcriptChannelId}
            onValueChange={(transcriptChannelId) => set({ transcriptChannelId })}
            allowNone
          />
        </SettingRow>
        <NumberRow
          id="max-tickets"
          label={t("settings.maxTicketsPerUser")}
          description={t("settings.maxTicketsPerUserDesc")}
          min={1}
          max={25}
          value={form.maxOpenPerUser}
          onChange={(maxOpenPerUser) => set({ maxOpenPerUser })}
        />
        <NumberRow
          id="auto-close"
          label={t("settings.autoClose")}
          description={t("settings.autoCloseDesc")}
          min={0}
          max={720}
          value={form.autoCloseHours}
          onChange={(autoCloseHours) => set({ autoCloseHours })}
        />
        <SettingRow
          id="naming-format"
          htmlFor="naming-format"
          label={t("settings.namingFormat")}
          description={t("settings.namingFormatHint")}
          error={
            form.namingFormat.trim() === ""
              ? t("common:form.fieldRequired", { field: t("settings.namingFormat") })
              : undefined
          }
        >
          <Input
            id="naming-format"
            aria-describedby="naming-format-desc"
            maxLength={50}
            value={form.namingFormat}
            onChange={(e) => set({ namingFormat: e.target.value })}
            className="font-mono"
          />
        </SettingRow>
      </SettingsGroup>
    </SettingsForm>
  );
}
