import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isEmptyMessage } from "@fluxcore/systems/messageBody";
import { EditorPanel } from "../../../shared/components/EditorPanel";
import { EmbedEditor, badPicture } from "../../../shared/components/EmbedEditor";
import { Field, FieldGroup } from "../../../shared/components/Field";
import { Icon } from "../../../shared/components/Icon";
import { inRange, NumberRow } from "../../../shared/components/NumberRow";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { ApiError } from "../../../shared/lib/client";
import type { CustomCommandAction, CustomCommandItem, CustomCommandResponse } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import {
  customCommandVariables,
  DiscordMessagePreview,
  usePreviewContext,
  VariableBrowser,
  VariableEditor,
} from "../../../shared/ui/variable-field";
import { useCreateCustomCommand, useUpdateCustomCommand } from "../hooks/useCustomCommands";

const MAX_ACTIONS = 5;
const MAX_COOLDOWN = 3600;

const TRIGGERS: { value: CustomCommandItem["triggerType"]; label: string; nameLabel: string }[] = [
  { value: "command", label: "triggerTypes.prefixCommand", nameLabel: "form.commandName" },
  { value: "keyword", label: "triggerTypes.keywordContains", nameLabel: "form.triggerText" },
  { value: "startsWith", label: "triggerTypes.startsWith", nameLabel: "form.triggerText" },
  { value: "regex", label: "triggerTypes.regex", nameLabel: "form.regexPattern" },
];

function toForm(command: CustomCommandItem | null) {
  return {
    name: command?.name ?? "",
    triggerType: command?.triggerType ?? TRIGGERS[0].value,
    responseType: command?.response.type ?? "text",
    content: command?.response.content ?? "",
    embed: command?.response.embed ?? { color: 0x5865f2 },
    actions: command?.actions ?? [],
    enabled: command?.enabled ?? true,
    cooldown: command?.cooldown ?? 0,
    allowedRoles: command?.allowedRoles ?? [],
    allowedChannels: command?.allowedChannels ?? [],
    deletesTrigger: command?.deletesTrigger ?? false,
    dmResponse: command?.dmResponse ?? false,
  };
}

interface CommandEditorProps {
  guildId: string;
  /** Null for a new one. */
  command: CustomCommandItem | null;
  readOnly: boolean;
  onClose: () => void;
}

export function CommandEditor({ guildId, command, readOnly, onClose }: CommandEditorProps) {
  const { t } = useTranslation(["commands", "common", "errors", "welcome"]);
  const real = usePreviewContext(guildId);
  const createCommand = useCreateCustomCommand(guildId);
  const updateCommand = useUpdateCustomCommand(guildId);
  const [saved] = useState(() => toForm(command));
  const [form, setForm] = useState(saved);
  const [tried, setTried] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));
  const setAction = (index: number, change: Partial<CustomCommandAction>) =>
    set({ actions: form.actions.map((action, i) => (i === index ? { ...action, ...change } : action)) });

  const nameMissing = form.name.trim() === "";
  const nameLabel = TRIGGERS.find((trigger) => trigger.value === form.triggerType)?.nameLabel ?? "form.triggerText";

  function save() {
    setTried(true);
    if (nameMissing) return void toast.error(t("validation.nameRequired"));
    if (!inRange(form.cooldown, 0, MAX_COOLDOWN)) {
      return void toast.error(t("common:form.numberRange", { min: 0, max: MAX_COOLDOWN }));
    }
    const response: CustomCommandResponse =
      form.responseType === "embed" ? { type: "embed", embed: form.embed } : { type: "text", content: form.content };
    const bad = form.responseType === "embed" && badPicture(form.embed, customCommandVariables);
    if (bad) return void toast.error(t("errors:validation.invalidFormat", { field: t(`welcome:embed.${bad}`) }));
    const actions = form.actions.filter((action) => action.roleId);
    // Giving a role without saying anything is fine; doing nothing is not.
    if (isEmptyMessage(response) && actions.length === 0) {
      return void toast.error(t("errors:validation.emptyMessage"));
    }

    const data = {
      name: form.name,
      triggerType: form.triggerType,
      response,
      actions,
      enabled: form.enabled,
      cooldown: form.cooldown,
      allowedRoles: form.allowedRoles,
      allowedChannels: form.allowedChannels,
      deletesTrigger: form.deletesTrigger,
      dmResponse: form.dmResponse,
    };
    const done = (key: string) => () => {
      toast.success(t(key));
      onClose();
    };
    const failed = (key: string) => (err: Error) => toast.error(err instanceof ApiError ? err.message : t(key));

    if (command) {
      updateCommand.mutate(
        { commandId: command.id, data },
        { onSuccess: done("toast.updated"), onError: failed("toast.updateFailed") },
      );
    } else {
      createCommand.mutate(data, { onSuccess: done("toast.created"), onError: failed("toast.createFailed") });
    }
  }

  return (
    <EditorPanel
      title={t(command ? "dialog.editCommand" : "dialog.createCommand")}
      saveLabel={t(command ? "actions.update" : "actions.create")}
      saving={createCommand.isPending || updateCommand.isPending}
      dirty={JSON.stringify(form) !== JSON.stringify(saved)}
      readOnly={readOnly}
      onSave={save}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="command-trigger" label={t("form.triggerType")}>
          <Select
            value={form.triggerType}
            onValueChange={(value) =>
              set({ triggerType: TRIGGERS.find((trigger) => trigger.value === value)?.value ?? form.triggerType })
            }
          >
            <SelectTrigger id="command-trigger">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRIGGERS.map((trigger) => (
                <SelectItem key={trigger.value} value={trigger.value}>
                  {t(trigger.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          id="command-name"
          label={t(nameLabel)}
          hint={form.triggerType === "command" && form.name ? t("triggerPrefix", { name: form.name }) : undefined}
          error={tried && nameMissing ? t("validation.nameRequired") : undefined}
        >
          <Input
            id="command-name"
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            aria-invalid={tried && nameMissing}
            className="font-mono"
          />
        </Field>
      </div>

      <FieldGroup title={t("form.response")}>
        <Tabs
          value={form.responseType}
          onValueChange={(type) => set({ responseType: type === "embed" ? "embed" : "text" })}
        >
          <TabsList>
            <TabsTrigger value="text">{t("badge.text")}</TabsTrigger>
            <TabsTrigger value="embed">{t("badge.embed")}</TabsTrigger>
          </TabsList>
          <TabsContent value="text" className="mt-4 space-y-4">
            <div className="space-y-2">
              <VariableEditor
                id="command-content"
                aria-label={t("form.message")}
                value={form.content}
                onChange={(content) => set({ content })}
                variables={customCommandVariables}
                multiline
                rows={4}
                maxLength={2000}
              />
              <VariableBrowser
                variables={customCommandVariables}
                onInsert={(token) => set({ content: form.content + token })}
              />
            </div>
            <DiscordMessagePreview variables={customCommandVariables} real={real} content={form.content} />
          </TabsContent>
          <TabsContent value="embed" className="mt-4">
            <EmbedEditor
              value={form.embed}
              onChange={(embed) => set({ embed })}
              real={real}
              variables={customCommandVariables}
              stacked
            />
          </TabsContent>
        </Tabs>
      </FieldGroup>

      <FieldGroup
        title={t("actionsSection.title", { count: form.actions.length })}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => set({ actions: [...form.actions, { type: "addRole", roleId: "" }] })}
            disabled={form.actions.length >= MAX_ACTIONS}
          >
            <Icon name="add" size={14} />
            {t("actions.addAction")}
          </Button>
        }
      >
        {form.actions.length > 0 && (
          <ul className="space-y-3">
            {form.actions.map((action, index) => (
              <li key={index} className="flex items-end gap-3 rounded-lg bg-surface-low p-4 glass-edge">
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                  <Field id={`action-type-${index}`} label={t("common:labels.type")}>
                    <Select
                      value={action.type}
                      onValueChange={(type) => setAction(index, { type: type === "removeRole" ? type : "addRole" })}
                    >
                      <SelectTrigger id={`action-type-${index}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="addRole">{t("actions.addRole")}</SelectItem>
                        <SelectItem value="removeRole">{t("actions.removeRole")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field id={`action-role-${index}`} label={t("common:labels.role")}>
                    <DiscordSelect
                      id={`action-role-${index}`}
                      guildId={guildId}
                      type="role"
                      value={action.roleId || null}
                      onValueChange={(roleId) => setAction(index, { roleId: roleId ?? "" })}
                    />
                  </Field>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                  onClick={() => set({ actions: form.actions.filter((_, i) => i !== index) })}
                  aria-label={t("common:actions.remove")}
                >
                  <Icon name="delete" size={16} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </FieldGroup>

      <FieldGroup title={t("common:labels.options")}>
        <div className="divide-y divide-border">
          <SwitchRow
            id="command-enabled"
            label={t("options.enabled")}
            description={t("options.enabledDesc")}
            checked={form.enabled}
            onChange={(enabled) => set({ enabled })}
          />
          <NumberRow
            id="command-cooldown"
            label={t("options.cooldown")}
            min={0}
            max={MAX_COOLDOWN}
            value={form.cooldown}
            onChange={(cooldown) => set({ cooldown })}
          />
          <SwitchRow
            id="command-delete-trigger"
            label={t("options.deleteTrigger")}
            description={t("options.deleteTriggerDesc")}
            checked={form.deletesTrigger}
            onChange={(deletesTrigger) => set({ deletesTrigger })}
          />
          <SwitchRow
            id="command-dm"
            label={t("options.dmResponse")}
            description={t("options.dmResponseDesc")}
            checked={form.dmResponse}
            onChange={(dmResponse) => set({ dmResponse })}
          />
        </div>
      </FieldGroup>

      <FieldGroup title={t("restrictions.title")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="command-channels" label={t("restrictions.allowedChannels")}>
            <DiscordMultiSelect
              id="command-channels"
              guildId={guildId}
              type="text"
              selectedIds={form.allowedChannels}
              onChange={(allowedChannels) => set({ allowedChannels })}
            />
          </Field>
          <Field id="command-roles" label={t("restrictions.allowedRoles")}>
            <DiscordMultiSelect
              id="command-roles"
              guildId={guildId}
              type="role"
              selectedIds={form.allowedRoles}
              onChange={(allowedRoles) => set({ allowedRoles })}
            />
          </Field>
        </div>
      </FieldGroup>
    </EditorPanel>
  );
}
