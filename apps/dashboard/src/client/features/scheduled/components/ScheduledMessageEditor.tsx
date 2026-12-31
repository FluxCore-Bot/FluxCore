import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isEmptyMessage } from "@fluxcore/systems/messageBody";
import { EditorPanel } from "../../../shared/components/EditorPanel";
import { EmbedEditor, badPicture } from "../../../shared/components/EmbedEditor";
import { Field, FieldGroup } from "../../../shared/components/Field";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { ApiError } from "../../../shared/lib/client";
import { formatDateTime } from "../../../shared/lib/format";
import type { ScheduledMessage, ScheduledMessageContent } from "../../../shared/lib/schemas";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import { SearchableSelect } from "../../../shared/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import {
  DiscordMessagePreview,
  scheduledVariables,
  usePreviewContext,
  VariableBrowser,
  VariableEditor,
} from "../../../shared/ui/variable-field";
import {
  useCreateScheduledMessage,
  useCronPreview,
  useUpdateScheduledMessage,
} from "../hooks/useScheduledMessages";
import { CRON_PRESETS, presetFor } from "../lib/schedule";

const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

function toForm(message: ScheduledMessage | null) {
  return {
    name: message?.name ?? "",
    channelId: message?.channelId ?? null,
    cronExpr: message?.cronExpr ?? CRON_PRESETS.daily9am,
    timezone: message?.timezone ?? browserTimezone(),
    enabled: message?.enabled ?? true,
    type: message?.message.type ?? "text",
    content: message?.message.content ?? "",
    embed: message?.message.embed ?? { color: 0xa3a6ff },
  };
}

interface ScheduledMessageEditorProps {
  guildId: string;
  /** Null for a new one. */
  message: ScheduledMessage | null;
  readOnly: boolean;
  onClose: () => void;
}

export function ScheduledMessageEditor({ guildId, message, readOnly, onClose }: ScheduledMessageEditorProps) {
  const { t } = useTranslation(["scheduled", "common", "errors", "welcome"]);
  const real = usePreviewContext(guildId);
  const createMessage = useCreateScheduledMessage(guildId);
  const updateMessage = useUpdateScheduledMessage(guildId);
  const [saved] = useState(() => toForm(message));
  const [form, setForm] = useState(saved);
  const [tried, setTried] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));

  const preset = presetFor(form.cronExpr);
  const [custom, setCustom] = useState(!preset);
  const { data: preview, isFetching } = useCronPreview(guildId, form.cronExpr, form.timezone);
  const nextRuns = preview?.nextRuns ?? [];
  const cronInvalid = form.cronExpr.trim() === "" || (!isFetching && nextRuns.length === 0);

  const timezones = useMemo(
    () => [...new Set(["UTC", saved.timezone, ...Intl.supportedValuesOf("timeZone")])],
    [saved.timezone],
  );

  const nameMissing = form.name.trim() === "";
  const body: ScheduledMessageContent =
    form.type === "embed" ? { type: "embed", embed: form.embed } : { type: "text", content: form.content };

  function save() {
    setTried(true);
    if (nameMissing) return void toast.error(t("validation.nameRequired"));
    if (!form.channelId) return void toast.error(t("validation.channelRequired"));
    const bad = form.type === "embed" && badPicture(form.embed, scheduledVariables);
    if (bad) return void toast.error(t("errors:validation.invalidFormat", { field: t(`welcome:embed.${bad}`) }));
    if (isEmptyMessage(body)) return void toast.error(t("errors:validation.emptyMessage"));

    const data = {
      name: form.name.trim(),
      channelId: form.channelId,
      message: body,
      cronExpr: form.cronExpr,
      timezone: form.timezone,
      enabled: form.enabled,
    };
    const done = (key: string) => () => {
      toast.success(t(key));
      onClose();
    };
    const failed = (key: string) => (err: Error) => toast.error(err instanceof ApiError ? err.message : t(key));

    if (message) {
      updateMessage.mutate(
        { id: message.id, ...data },
        { onSuccess: done("toast.updated"), onError: failed("toast.updateFailed") },
      );
    } else {
      createMessage.mutate(data, { onSuccess: done("toast.created"), onError: failed("toast.createFailed") });
    }
  }

  return (
    <EditorPanel
      title={t(message ? "dialog.editTitle" : "dialog.createTitle")}
      saveLabel={t(message ? "actions.save" : "empty.createButton")}
      saving={createMessage.isPending || updateMessage.isPending}
      dirty={JSON.stringify(form) !== JSON.stringify(saved)}
      readOnly={readOnly}
      onSave={save}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="message-name"
          label={t("form.name")}
          error={tried && nameMissing ? t("validation.nameRequired") : undefined}
        >
          <Input
            id="message-name"
            value={form.name}
            maxLength={100}
            onChange={(e) => set({ name: e.target.value })}
            aria-invalid={tried && nameMissing}
          />
        </Field>
        <Field
          id="message-channel"
          label={t("form.channel")}
          error={tried && !form.channelId ? t("validation.channelRequired") : undefined}
        >
          <DiscordSelect
            id="message-channel"
            guildId={guildId}
            type="post"
            value={form.channelId}
            onValueChange={(channelId) => set({ channelId })}
            invalid={tried && !form.channelId}
          />
        </Field>
      </div>
      <SwitchRow
        id="message-enabled"
        label={t("form.enabled")}
        description={t("form.enabledDesc")}
        checked={form.enabled}
        onChange={(enabled) => set({ enabled })}
      />

      <FieldGroup title={t("table.schedule")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="message-preset" label={t("form.schedulePreset")}>
            <Select
              value={custom || !preset ? "custom" : preset}
              onValueChange={(value) => {
                setCustom(value === "custom");
                if (value in CRON_PRESETS) set({ cronExpr: CRON_PRESETS[value] });
              }}
            >
              <SelectTrigger id="message-preset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.keys(CRON_PRESETS).map((key) => (
                  <SelectItem key={key} value={key}>
                    {t(`cronPresets.${key}`)}
                  </SelectItem>
                ))}
                <SelectItem value="custom">{t("cronPresets.custom")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field id="message-timezone" label={t("form.timezone")}>
            <SearchableSelect
              id="message-timezone"
              options={timezones.map((zone) => ({ value: zone, label: zone.replaceAll("_", " "), keywords: zone }))}
              value={form.timezone}
              onValueChange={(timezone) => timezone && set({ timezone })}
              searchPlaceholder={t("common:actions.search")}
              noResultsLabel={t("common:empty.noResults")}
            />
          </Field>
          {(custom || !preset) && (
            <Field
              id="message-cron"
              label={t("form.cronExpression")}
              error={
                cronInvalid
                  ? t("errors:validation.invalidFormat", { field: t("form.cronExpression") })
                  : undefined
              }
            >
              <Input
                id="message-cron"
                value={form.cronExpr}
                onChange={(e) => set({ cronExpr: e.target.value })}
                className="font-mono"
                aria-invalid={cronInvalid}
                aria-describedby={cronInvalid ? "message-cron-error" : undefined}
              />
            </Field>
          )}
        </div>
        {nextRuns.length > 0 && (
          <div className="text-sm">
            <p className="text-text-muted">{t("cronPreview.nextRuns")}</p>
            <ul className="mt-1 space-y-0.5 tabular-nums">
              {nextRuns.slice(0, 3).map((run) => (
                <li key={run}>{formatDateTime(run)}</li>
              ))}
            </ul>
          </div>
        )}
      </FieldGroup>

      <FieldGroup title={t("form.messageContent")}>
        <Tabs value={form.type} onValueChange={(type) => set({ type: type === "embed" ? "embed" : "text" })}>
          <TabsList>
            <TabsTrigger value="text">{t("form.text")}</TabsTrigger>
            <TabsTrigger value="embed">{t("form.embed")}</TabsTrigger>
          </TabsList>
          <TabsContent value="text" className="mt-4 space-y-4">
            <div className="space-y-2">
              <VariableEditor
                id="message-content"
                aria-label={t("form.messageContent")}
                value={form.content}
                onChange={(content) => set({ content })}
                variables={scheduledVariables}
                multiline
                rows={5}
                maxLength={2000}
              />
              <div className="flex items-center justify-between gap-3">
                <VariableBrowser
                  variables={scheduledVariables}
                  onInsert={(token) => set({ content: form.content + token })}
                />
                <p className="text-xs text-text-muted">{t("characters", { count: form.content.length })}</p>
              </div>
            </div>
            <DiscordMessagePreview variables={scheduledVariables} real={real} content={form.content} />
          </TabsContent>
          <TabsContent value="embed" className="mt-4">
            <EmbedEditor
              value={form.embed}
              onChange={(embed) => set({ embed })}
              real={real}
              variables={scheduledVariables}
              stacked
            />
          </TabsContent>
        </Tabs>
      </FieldGroup>
    </EditorPanel>
  );
}
