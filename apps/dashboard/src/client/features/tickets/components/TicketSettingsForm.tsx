import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
import { ApiError } from "../../../shared/lib/client";
import type { TicketSettingsItem } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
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

  const hint = (id: string, text: string) => (
    <p id={id} className="mt-1 text-xs text-text-muted">
      {text}
    </p>
  );

  return (
    <form onSubmit={save} className="space-y-6">
      {prompt}
      <div>
        <Label htmlFor="staff-roles">{t("settings.staffRolesPlaceholder")}</Label>
        <DiscordMultiSelect
          id="staff-roles"
          guildId={guildId}
          type="role"
          selectedIds={form.staffRoleIds}
          onChange={(staffRoleIds) => set({ staffRoleIds })}
          placeholder={t("settings.staffRolesPlaceholder")}
        />
        {hint("staff-roles-hint", t("settings.staffRolesDesc"))}
      </div>
      <div>
        <Label htmlFor="transcript-channel">{t("settings.transcriptChannel")}</Label>
        <DiscordSelect
          id="transcript-channel"
          describedBy="transcript-channel-hint"
          guildId={guildId}
          type="text"
          value={form.transcriptChannelId}
          onValueChange={(transcriptChannelId) => set({ transcriptChannelId })}
          allowNone
        />
        {hint("transcript-channel-hint", t("settings.transcriptChannelDesc"))}
      </div>
      <div>
        <Label htmlFor="max-tickets">{t("settings.maxTicketsPerUser")}</Label>
        <Input
          id="max-tickets"
          aria-describedby="max-tickets-hint"
          type="number"
          required
          min={1}
          max={25}
          value={form.maxOpenPerUser}
          onChange={(e) => set({ maxOpenPerUser: e.target.value })}
          className="w-24"
        />
        {hint("max-tickets-hint", t("settings.maxTicketsPerUserDesc"))}
      </div>
      <div>
        <Label htmlFor="auto-close">{t("settings.autoClose")}</Label>
        <Input
          id="auto-close"
          aria-describedby="auto-close-hint"
          type="number"
          required
          min={0}
          max={720}
          value={form.autoCloseHours}
          onChange={(e) => set({ autoCloseHours: e.target.value })}
          className="w-24"
        />
        {hint("auto-close-hint", t("settings.autoCloseDesc"))}
      </div>
      <div>
        <Label htmlFor="naming-format">{t("settings.namingFormat")}</Label>
        <Input
          id="naming-format"
          aria-describedby="naming-format-hint"
          required
          maxLength={50}
          value={form.namingFormat}
          onChange={(e) => set({ namingFormat: e.target.value })}
          className="max-w-sm font-mono"
        />
        {hint("naming-format-hint", t("settings.namingFormatHint"))}
      </div>
      <Button type="submit" disabled={!dirty || update.isPending}>
        {t("common:actions.save")}
      </Button>
    </form>
  );
}
