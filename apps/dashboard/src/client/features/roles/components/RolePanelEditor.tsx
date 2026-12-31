import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { EditorPanel } from "../../../shared/components/EditorPanel";
import { Field, FieldGroup } from "../../../shared/components/Field";
import { Icon } from "../../../shared/components/Icon";
import { useRoles } from "../../../shared/hooks/useRoles";
import { ApiError } from "../../../shared/lib/client";
import type { RolePanelEntryItem, RolePanelItem } from "../../../shared/lib/schemas";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { Button } from "../../../shared/ui/button";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Textarea } from "../../../shared/ui/textarea";
import { useCreateRolePanel, useUpdateRolePanel } from "../hooks/useRolePanels";
import { RolePanelPreview } from "./RolePanelPreview";

const MAX_ENTRIES = 25;
const TYPES: RolePanelItem["type"][] = ["button", "dropdown", "reaction"];
const MODES: RolePanelItem["mode"][] = ["toggle", "unique", "verify"];
const STYLES = [
  { value: 1, label: "buttonStyles.primary" },
  { value: 2, label: "buttonStyles.secondary" },
  { value: 3, label: "buttonStyles.success" },
  { value: 4, label: "buttonStyles.danger" },
];

const newEntry = (): RolePanelEntryItem => ({ roleId: "", label: "", emoji: "", description: "", style: 2 });

function readEmbed(embed: string): { title: string; description: string } {
  try {
    const { title, description } = JSON.parse(embed) as { title?: string; description?: string };
    return { title: title ?? "", description: description ?? "" };
  } catch {
    return { title: "", description: "" };
  }
}

function toForm(panel: RolePanelItem | null) {
  if (!panel) {
    return {
      name: "",
      type: TYPES[0],
      mode: MODES[0],
      channelId: null as string | null,
      title: "",
      description: "",
      entries: [newEntry()],
      minRoles: "",
      maxRoles: "",
    };
  }
  return {
    name: panel.name,
    type: panel.type,
    mode: panel.mode,
    channelId: panel.channelId as string | null,
    ...readEmbed(panel.embed),
    entries: panel.roles.length > 0 ? panel.roles : [newEntry()],
    minRoles: panel.minRoles?.toString() ?? "",
    maxRoles: panel.maxRoles?.toString() ?? "",
  };
}

interface RolePanelEditorProps {
  guildId: string;
  /** Null for a new one. */
  panel: RolePanelItem | null;
  readOnly: boolean;
  onClose: () => void;
}

export function RolePanelEditor({ guildId, panel, readOnly, onClose }: RolePanelEditorProps) {
  const { t } = useTranslation(["roles", "common"]);
  const { data: roles } = useRoles(guildId);
  const createPanel = useCreateRolePanel(guildId);
  const updatePanel = useUpdateRolePanel(guildId);
  const [saved] = useState(() => toForm(panel));
  const [form, setForm] = useState(saved);
  const [tried, setTried] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));

  const setEntry = (index: number, change: Partial<RolePanelEntryItem>) =>
    set({ entries: form.entries.map((entry, i) => (i === index ? { ...entry, ...change } : entry)) });

  // Members would otherwise lose the entry without a word: use the role's name.
  const named = (entry: RolePanelEntryItem) => ({
    ...entry,
    label: (entry.label.trim() || roles?.find((role) => role.id === entry.roleId)?.name || entry.roleId).slice(0, 80),
  });
  // An untouched row means nothing; one without its role cannot be saved.
  const filled = form.entries.filter((entry) => entry.roleId || entry.label.trim());

  const nameMissing = form.name.trim() === "";
  const limit = (text: string) => (form.type === "dropdown" && text !== "" ? Number(text) : null);

  function save() {
    setTried(true);
    if (nameMissing) return void toast.error(t("toast.nameRequired"));
    if (!form.channelId) return void toast.error(t("toast.channelRequired"));
    if (filled.some((entry) => !entry.roleId)) return void toast.error(t("toast.roleRequired"));

    const data = {
      name: form.name.trim(),
      type: form.type,
      mode: form.mode,
      channelId: form.channelId,
      embed: JSON.stringify({ title: form.title || undefined, description: form.description || undefined }),
      roles: filled.map(named),
    };
    const failed = (fallback: string) => (err: Error) =>
      toast.error(err instanceof ApiError ? err.message : t(fallback));

    if (panel) {
      updatePanel.mutate(
        {
          panelId: panel.id,
          data: { ...data, minRoles: limit(form.minRoles), maxRoles: limit(form.maxRoles) },
        },
        {
          onSuccess: (done) => {
            toastOutcome(t("toast.updated"), done);
            onClose();
          },
          onError: failed("toast.updateFailed"),
        },
      );
    } else {
      createPanel.mutate(
        { ...data, minRoles: limit(form.minRoles) ?? undefined, maxRoles: limit(form.maxRoles) ?? undefined },
        {
          onSuccess: () => {
            toast.success(t("toast.created"));
            onClose();
          },
          onError: failed("toast.createFailed"),
        },
      );
    }
  }

  return (
    <EditorPanel
      title={t(panel ? "dialog.editPanel" : "dialog.createPanel")}
      saveLabel={t(panel ? "actions.update" : "actions.create")}
      saving={createPanel.isPending || updatePanel.isPending}
      dirty={JSON.stringify(form) !== JSON.stringify(saved)}
      readOnly={readOnly}
      onSave={save}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="panel-name" label={t("form.name")} error={tried && nameMissing ? t("toast.nameRequired") : undefined}>
          <Input
            id="panel-name"
            value={form.name}
            maxLength={100}
            onChange={(e) => set({ name: e.target.value })}
            aria-invalid={tried && nameMissing}
            placeholder={t("form.namePlaceholder")}
          />
        </Field>
        <Field
          id="panel-channel"
          label={t("form.channel")}
          error={tried && !form.channelId ? t("toast.channelRequired") : undefined}
        >
          <DiscordSelect
            id="panel-channel"
            guildId={guildId}
            type="text"
            value={form.channelId}
            onValueChange={(channelId) => set({ channelId })}
            invalid={tried && !form.channelId}
          />
        </Field>
        <Field id="panel-type" label={t("form.type")}>
          <Select
            value={form.type}
            onValueChange={(value) => set({ type: TYPES.find((type) => type === value) ?? form.type })}
          >
            <SelectTrigger id="panel-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {t(`panelTypes.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="panel-mode" label={t("form.mode")}>
          <Select
            value={form.mode}
            onValueChange={(value) => set({ mode: MODES.find((mode) => mode === value) ?? form.mode })}
          >
            <SelectTrigger id="panel-mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODES.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {t(`panelModeDescriptions.${mode}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {form.type === "dropdown" && (
          <>
            <Field id="min-roles" label={t("form.minRoles")}>
              <Input
                id="min-roles"
                type="number"
                min={0}
                max={MAX_ENTRIES}
                value={form.minRoles}
                onChange={(e) => set({ minRoles: e.target.value })}
                placeholder={t("form.minRolesPlaceholder")}
              />
            </Field>
            <Field id="max-roles" label={t("form.maxRoles")}>
              <Input
                id="max-roles"
                type="number"
                min={1}
                max={MAX_ENTRIES}
                value={form.maxRoles}
                onChange={(e) => set({ maxRoles: e.target.value })}
                placeholder={t("form.maxRolesPlaceholder")}
              />
            </Field>
          </>
        )}
      </div>

      <FieldGroup title={t("form.embedSection")}>
        <Field id="embed-title" label={t("form.embedTitle")}>
          <Input
            id="embed-title"
            value={form.title}
            maxLength={256}
            onChange={(e) => set({ title: e.target.value })}
            placeholder={t("form.embedTitlePlaceholder")}
          />
        </Field>
        <Field id="embed-description" label={t("form.embedDescription")}>
          <Textarea
            id="embed-description"
            rows={3}
            value={form.description}
            maxLength={4096}
            onChange={(e) => set({ description: e.target.value })}
            placeholder={t("form.embedDescriptionPlaceholder")}
          />
        </Field>
      </FieldGroup>

      <FieldGroup
        title={t("form.rolesCount", { count: form.entries.length })}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => set({ entries: [...form.entries, newEntry()] })}
            disabled={form.entries.length >= MAX_ENTRIES}
          >
            <Icon name="add" size={14} />
            {t("form.addRole")}
          </Button>
        }
      >
        <ol className="space-y-3">
          {form.entries.map((entry, index) => (
            <li key={index} className="flex items-start gap-3 rounded-lg bg-surface-low p-4 glass-edge">
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                <Field id={`entry-role-${index}`} label={t("entry.role")}>
                  <DiscordSelect
                    id={`entry-role-${index}`}
                    guildId={guildId}
                    type="role"
                    value={entry.roleId || null}
                    onValueChange={(roleId) => setEntry(index, { roleId: roleId ?? "" })}
                    invalid={tried && !entry.roleId && entry.label.trim() !== ""}
                  />
                </Field>
                <Field id={`entry-label-${index}`} label={t("entry.label")}>
                  <Input
                    id={`entry-label-${index}`}
                    value={entry.label}
                    maxLength={80}
                    onChange={(e) => setEntry(index, { label: e.target.value })}
                    placeholder={roles?.find((role) => role.id === entry.roleId)?.name}
                  />
                </Field>
                <Field id={`entry-emoji-${index}`} label={t("entry.emoji")}>
                  <Input
                    id={`entry-emoji-${index}`}
                    value={entry.emoji ?? ""}
                    onChange={(e) => setEntry(index, { emoji: e.target.value })}
                  />
                </Field>
                {form.type === "dropdown" && (
                  <Field id={`entry-description-${index}`} label={t("entry.description")}>
                    <Input
                      id={`entry-description-${index}`}
                      value={entry.description ?? ""}
                      maxLength={100}
                      onChange={(e) => setEntry(index, { description: e.target.value })}
                    />
                  </Field>
                )}
                {form.type === "button" && (
                  <Field id={`entry-style-${index}`} label={t("entry.style")}>
                    <Select
                      value={String(entry.style ?? 2)}
                      onValueChange={(style) => setEntry(index, { style: Number(style) })}
                    >
                      <SelectTrigger id={`entry-style-${index}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STYLES.map((style) => (
                          <SelectItem key={style.value} value={String(style.value)}>
                            {t(style.label)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                onClick={() => set({ entries: form.entries.filter((_, i) => i !== index) })}
                disabled={form.entries.length <= 1}
                aria-label={t("actions.removeEntry")}
              >
                <Icon name="delete" size={16} />
              </Button>
            </li>
          ))}
        </ol>
      </FieldGroup>

      <FieldGroup title={t("preview.title")}>
        <RolePanelPreview
          type={form.type}
          title={form.title || form.name}
          description={form.description}
          entries={filled.map(named)}
        />
      </FieldGroup>
    </EditorPanel>
  );
}
