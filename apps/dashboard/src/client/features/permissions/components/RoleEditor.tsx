import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { Field } from "../../../shared/components/Field";
import { Icon } from "../../../shared/components/Icon";
import { SaveBar } from "../../../shared/components/SaveBar";
import { useDraft } from "../../../shared/hooks/useDraft";
import type { DashboardRole } from "../../../shared/lib/schemas";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button";
import { ColorPicker } from "../../../shared/ui/color-picker";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { Skeleton } from "../../../shared/ui/skeleton";
import { Switch } from "../../../shared/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import {
  matchPermission,
  useDeleteDashboardRole,
  usePermissionRegistry,
  usePermissions,
  useUpdateDashboardRole,
} from "../hooks/usePermissions";
import { needsLookupsPermission } from "../lookupsWarning";
import { PermissionGrid } from "./PermissionGrid";
import { RoleMembers } from "./RoleMembers";

const DEFAULT_COLOR = "#a3a6ff";
const LOOKUPS = "dashboard.lookups.view";

interface RoleEditorProps {
  guildId: string;
  role: DashboardRole;
  readOnly: boolean;
  onDeleted: () => void;
  /** Lets the page ask before another role replaces this one. */
  onDirtyChange: (dirty: boolean) => void;
}

/** One role: what it allows, and who has it. Mount it with a key per role. */
export function RoleEditor({ guildId, role, readOnly, onDeleted, onDirtyChange }: RoleEditorProps) {
  const { t } = useTranslation(["permissions", "common"]);
  const { isOwner, permissions: mine } = usePermissions(guildId);
  const { data: registry = [], isLoading, isError } = usePermissionRegistry(guildId);
  const updateRole = useUpdateDashboardRole(guildId);
  const deleteRole = useDeleteDashboardRole(guildId);
  const [confirming, setConfirming] = useState(false);

  const saved = {
    name: role.name,
    color: role.color ?? DEFAULT_COLOR,
    isDefault: role.isDefault,
    permissions: [...role.permissions].sort(),
  };
  const { draft = saved, set, reset, dirty } = useDraft(saved);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const canGrant = (key: string) => isOwner || matchPermission(new Set(mine), key);
  // Sorted, so ticking a box and unticking it again leaves nothing to save.
  const setPermissions = (permissions: string[]) => set({ permissions: permissions.sort() });
  const nameMissing = draft.name.trim() === "";

  function save() {
    updateRole.mutate(
      { roleId: role.id, data: { ...draft, name: draft.name.trim() } },
      { onSuccess: () => toast.success(t("toast.roleUpdated")), onError: (err) => toast.error(err.message) },
    );
  }

  return (
    <section aria-labelledby="role-title" className="space-y-4">
      <div className="flex min-h-9 items-center gap-3">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: draft.color }} />
        <h2 id="role-title" className="min-w-0 flex-1 truncate text-base font-semibold">
          {role.name}
        </h2>
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon"
            className="hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
            onClick={() => setConfirming(true)}
            title={t("roleList.delete")}
            aria-label={`${t("roleList.delete")}: ${role.name}`}
          >
            <Icon name="delete" size={16} />
          </Button>
        )}
      </div>

      <Tabs defaultValue="permissions">
        <TabsList>
          <TabsTrigger value="permissions">{t("roleEditor.permissions")}</TabsTrigger>
          <TabsTrigger value="members">
            {t("roleEditor.membersSection.title")} <span className="ms-1.5 tabular-nums">{role.memberCount}</span>
          </TabsTrigger>
        </TabsList>

        {/* Stays mounted, so a look at the members does not lose unsaved ticks. */}
        <TabsContent value="permissions" forceMount className="mt-4 data-[state=inactive]:hidden">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (dirty && !nameMissing && !updateRole.isPending) save();
            }}
          >
            <fieldset disabled={readOnly} className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start gap-4">
                <div className="min-w-48 flex-1">
                  <Field
                    id="role-name"
                    label={t("roleEditor.name")}
                    error={nameMissing ? t("common:form.fieldRequired", { field: t("roleEditor.name") }) : undefined}
                  >
                    <Input
                      id="role-name"
                      value={draft.name}
                      maxLength={32}
                      onChange={(e) => set({ name: e.target.value })}
                      aria-invalid={nameMissing}
                    />
                  </Field>
                </div>
                <Field id="role-color" label={t("roleEditor.color")}>
                  <ColorPicker
                    id="role-color"
                    aria-label={t("roleEditor.color")}
                    value={draft.color}
                    onChange={(color) => set({ color })}
                  />
                </Field>
                <div>
                  <Label htmlFor="role-default">{t("roleEditor.defaultRole")}</Label>
                  <div className="flex h-9 items-center">
                    <Switch
                      id="role-default"
                      checked={draft.isDefault}
                      onCheckedChange={(isDefault) => set({ isDefault })}
                    />
                  </div>
                </div>
              </div>

              {needsLookupsPermission(new Set(draft.permissions)) && (
                <Alert variant="warning" data-testid="lookups-warning">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{t("roleEditor.lookupsWarning")}</span>
                    {!readOnly && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!canGrant(LOOKUPS)}
                        onClick={() => setPermissions([...draft.permissions, LOOKUPS])}
                      >
                        {t("roleEditor.grantLookups")}
                      </Button>
                    )}
                  </div>
                </Alert>
              )}

              {isLoading ? (
                <div className="space-y-2" data-testid="permission-registry-loading">
                  {[1, 2, 3].map((row) => (
                    <Skeleton key={row} className="h-20 w-full" />
                  ))}
                </div>
              ) : isError ? (
                <Alert variant="destructive" data-testid="permission-registry-error">
                  {t("roleEditor.registryError")}
                </Alert>
              ) : registry.length === 0 ? (
                <p className="text-sm text-text-muted" data-testid="permission-registry-empty">
                  {t("roleEditor.registryEmpty")}
                </p>
              ) : (
                <PermissionGrid
                  roleName={role.name}
                  registry={registry}
                  permissions={draft.permissions}
                  onChange={setPermissions}
                  canGrant={canGrant}
                />
              )}
            </fieldset>
            <SaveBar dirty={dirty} saving={updateRole.isPending} invalid={nameMissing} onDiscard={reset} />
          </form>
        </TabsContent>

        <TabsContent value="members" className="mt-4">
          <RoleMembers guildId={guildId} role={role} readOnly={readOnly} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("confirm.deleteTitle", { name: role.name })}
        description={t("confirm.deleteMessage")}
        confirmLabel={t("deleteButton.delete")}
        destructive
        onConfirm={() =>
          deleteRole.mutate(role.id, {
            onSuccess: () => {
              toast.success(t("toast.roleDeleted"));
              onDeleted();
            },
            onError: (err) => toast.error(err.message),
          })
        }
      />
    </section>
  );
}
