import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { SaveBar } from "../../../shared/components/SaveBar";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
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
    maxOpenPerUser: String(settings.maxOpenPerUser),
    autoCloseHours: String(settings.autoCloseHours),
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
  const [form, setForm] = useState(() => toForm(settings));
  const update = useUpdateTicketSettings(guildId);
  useEffect(() => setForm(toForm(settings)), [settings]);

  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(settings));

  const { prompt } = useDiscardPrompt(dirty);

  const save = (event: FormEvent) => {
    event.preventDefault();
    update.mutate(
      {
        ...form,
        maxOpenPerUser: Number(form.maxOpenPerUser),
        autoCloseHours: Number(form.autoCloseHours),
      },
      {
        onSuccess: () => toast.success(t("toast.settingsSaved")),
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.settingsFailed")),
      },
    );
  };

  return (
    <form onSubmit={save}>
      {prompt}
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
        <SettingRow
          id="max-tickets"
          htmlFor="max-tickets"
          label={t("settings.maxTicketsPerUser")}
          description={t("settings.maxTicketsPerUserDesc")}
        >
          <Input
            id="max-tickets"
            aria-describedby="max-tickets-desc"
            type="number"
            required
            min={1}
            max={25}
            value={form.maxOpenPerUser}
            onChange={(e) => set({ maxOpenPerUser: e.target.value })}
            className="w-24"
          />
        </SettingRow>
        <SettingRow
          id="auto-close"
          htmlFor="auto-close"
          label={t("settings.autoClose")}
          description={t("settings.autoCloseDesc")}
        >
          <Input
            id="auto-close"
            aria-describedby="auto-close-desc"
            type="number"
            required
            min={0}
            max={720}
            value={form.autoCloseHours}
            onChange={(e) => set({ autoCloseHours: e.target.value })}
            className="w-24"
          />
        </SettingRow>
        <SettingRow
          id="naming-format"
          htmlFor="naming-format"
          label={t("settings.namingFormat")}
          description={t("settings.namingFormatHint")}
        >
          <Input
            id="naming-format"
            aria-describedby="naming-format-desc"
            required
            maxLength={50}
            value={form.namingFormat}
            onChange={(e) => set({ namingFormat: e.target.value })}
            className="font-mono"
          />
        </SettingRow>
      </SettingsGroup>
      <SaveBar dirty={dirty} saving={update.isPending} onDiscard={() => setForm(toForm(settings))} />
    </form>
  );
}
