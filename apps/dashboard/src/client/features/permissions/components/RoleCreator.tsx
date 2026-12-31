import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ROLE_PRESETS } from "@fluxcore/types";
import { EditorPanel } from "../../../shared/components/EditorPanel";
import { Field, FieldGroup } from "../../../shared/components/Field";
import type { DashboardRole } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { ColorPicker } from "../../../shared/ui/color-picker";
import { Input } from "../../../shared/ui/input";
import { useCreateDashboardRole, useCreateRoleFromPreset } from "../hooks/usePermissions";

const EMPTY = { name: "", color: "#a3a6ff" };

interface RoleCreatorProps {
  guildId: string;
  onCreated: (role: DashboardRole) => void;
  onClose: () => void;
}

/** Makes a role from a preset at once, or an empty one to fill in. */
export function RoleCreator({ guildId, onCreated, onClose }: RoleCreatorProps) {
  const { t } = useTranslation(["permissions", "common"]);
  const createRole = useCreateDashboardRole(guildId);
  const createFromPreset = useCreateRoleFromPreset(guildId);
  const [form, setForm] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const missing = tried && form.name.trim() === "";
  const saving = createRole.isPending || createFromPreset.isPending;

  const outcome = (message: string) => ({
    onSuccess: (role: DashboardRole) => {
      toast.success(message);
      onCreated(role);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function save() {
    setTried(true);
    const name = form.name.trim();
    if (name) {
      createRole.mutate({ name, color: form.color, permissions: [] }, outcome(t("toast.roleCreated", { name })));
    }
  }

  return (
    <EditorPanel
      title={t("createDialog.title")}
      saveLabel={t("createButton.create")}
      saving={saving}
      dirty={JSON.stringify(form) !== JSON.stringify(EMPTY)}
      onSave={save}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="new-role-name"
          label={t("createDialog.name")}
          error={missing ? t("common:form.fieldRequired", { field: t("createDialog.name") }) : undefined}
        >
          <Input
            id="new-role-name"
            value={form.name}
            maxLength={32}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t("createDialog.namePlaceholder")}
            aria-invalid={missing}
          />
        </Field>
        <Field id="new-role-color" label={t("createDialog.color")}>
          <ColorPicker
            id="new-role-color"
            aria-label={t("createDialog.color")}
            value={form.color}
            onChange={(color) => setForm({ ...form, color })}
          />
        </Field>
      </div>
      <FieldGroup title={t("presets.title")}>
        <div className="flex flex-wrap gap-2">
          {Object.entries(ROLE_PRESETS).map(([key, preset]) => (
            <Button
              key={key}
              variant="outline"
              disabled={saving}
              onClick={() => createFromPreset.mutate(key, outcome(t("presets.createdToast", { name: preset.name })))}
            >
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: preset.color }} />
              {preset.name}
            </Button>
          ))}
        </div>
      </FieldGroup>
    </EditorPanel>
  );
}
