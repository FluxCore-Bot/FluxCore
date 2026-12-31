import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AuditLog } from "../../../features/permissions/components/AuditLog";
import { RoleCreator } from "../../../features/permissions/components/RoleCreator";
import { RoleEditor } from "../../../features/permissions/components/RoleEditor";
import {
  useDashboardRoles,
  usePermissions,
  useUpdateDashboardSettings,
} from "../../../features/permissions/hooks/usePermissions";
import { PanelPresence } from "../../../shared/components/PanelPresence";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { PageHeader } from "../../../shared/components/PageHeader";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Switch } from "../../../shared/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

/** Whether roles restrict anyone. Only the owner may change it. */
function PermissionSystem({ guildId }: { guildId: string }) {
  const { t } = useTranslation("permissions");
  const { isOwner, requirePermissions } = usePermissions(guildId);
  const updateSettings = useUpdateDashboardSettings(guildId);
  const [confirming, setConfirming] = useState(false);

  // Unknown is not "off": saying so would be a false claim about the server.
  if (requirePermissions === undefined) return null;

  const turn = (on: boolean) =>
    updateSettings.mutate(
      { requirePermissions: on },
      {
        onSuccess: () => toast.success(t(on ? "permissionSystem.enabledToast" : "permissionSystem.disabledToast")),
        onError: (err) => toast.error(err.message),
      },
    );

  return (
    <>
      <SettingsGroup>
        <SettingRow
          id="permission-system"
          label={t("permissionSystem.title")}
          description={t(requirePermissions ? "permissionSystem.active" : "permissionSystem.inactive")}
          layout="inline"
        >
          <Switch
            aria-labelledby="permission-system-label"
            aria-describedby="permission-system-desc"
            checked={requirePermissions}
            disabled={!isOwner || updateSettings.isPending}
            onCheckedChange={(on) => {
              // Turning it on can lock people out, so that way asks first.
              if (on) setConfirming(true);
              else turn(false);
            }}
          />
        </SettingRow>
      </SettingsGroup>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("permissionSystem.enableTitle")}
        description={t("permissionSystem.enableDesc")}
        onConfirm={() => turn(true)}
      />
    </>
  );
}

export function PermissionsPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("permissions");
  const { isOwner, can, isLoading } = usePermissions(guildId);
  const { data: roles } = useDashboardRoles(guildId);
  const canManage = can("dashboard.roles.manage");
  const canViewAudit = can("dashboard.audit.view");

  const [openId, setOpenId] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { guard, prompt } = useDiscardPrompt(dirty);

  if (isLoading || !roles) return <PageSkeleton tabCount={2} />;

  const open = roles.find((role) => role.id === openId) ?? roles[0];
  const create = canManage && (
    <Button onClick={() => guard(() => setCreating(true))}>
      <Icon name="add" size={16} />
      {t("actions.createRole")}
    </Button>
  );

  return (
    <div className="space-y-6">
      {prompt}
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={create} />
      <PermissionSystem guildId={guildId} />

      <Tabs defaultValue="roles">
        <TabsList>
          <TabsTrigger value="roles">{t("tabs.roles")}</TabsTrigger>
          {canViewAudit && <TabsTrigger value="audit">{t("tabs.auditLog")}</TabsTrigger>}
        </TabsList>

        {/* Stays mounted, so a look at the log does not lose unsaved ticks. */}
        <TabsContent value="roles" forceMount className="mt-4 data-[state=inactive]:hidden">
          {open ? (
            <div className="grid items-start gap-x-8 gap-y-6 md:grid-cols-[14rem_minmax(0,1fr)]">
              <ul aria-label={t("roleList.title")} className="space-y-1 md:sticky md:top-20">
                {roles.map((role) => (
                  <li key={role.id}>
                    <button
                      type="button"
                      aria-current={role === open}
                      onClick={() => {
                        if (role !== open) guard(() => setOpenId(role.id));
                      }}
                      className={`flex min-h-10 w-full items-center gap-3 rounded-md px-3 py-2 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11 ${
                        role === open
                          ? "bg-surface-high font-medium text-text"
                          : "text-text-muted hover:bg-surface-high hover:text-text"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: role.color ?? "#666" }}
                      />
                      <span className="min-w-0 flex-1 truncate">{role.name}</span>
                      {role.isDefault && <Badge variant="secondary">{t("roleList.default")}</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
              <RoleEditor
                key={open.id}
                guildId={guildId}
                role={open}
                readOnly={!canManage}
                onDeleted={() => setOpenId(undefined)}
                onDirtyChange={setDirty}
              />
            </div>
          ) : (
            <EmptyState icon="shield_person" title={t("roleList.empty")} action={create} />
          )}
        </TabsContent>

        {canViewAudit && (
          <TabsContent value="audit" className="mt-4">
            <AuditLog guildId={guildId} ownOnly={!isOwner} />
          </TabsContent>
        )}
      </Tabs>

      <PanelPresence>
        {creating && (
          <RoleCreator
            guildId={guildId}
            onClose={() => setCreating(false)}
            onCreated={(role) => {
              setOpenId(role.id);
              setCreating(false);
            }}
          />
        )}
      </PanelPresence>
    </div>
  );
}
