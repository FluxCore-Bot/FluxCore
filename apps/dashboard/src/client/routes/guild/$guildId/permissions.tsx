import { useState, useEffect, useMemo } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { LoadError } from "../../../shared/components/LoadError";
import { PageHeader } from "../../../shared/components/PageHeader";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Icon } from "../../../shared/components/Icon";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { Switch } from "../../../shared/ui/switch";
import { Badge } from "../../../shared/ui/badge";
import { Card, CardContent } from "../../../shared/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "../../../shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import { Separator } from "../../../shared/ui/separator";
import { ColorPicker } from "../../../shared/ui/color-picker";
import { ScrollArea } from "../../../shared/ui/scroll-area";
import { Checkbox } from "../../../shared/ui/checkbox";
import { Skeleton } from "../../../shared/ui/skeleton";
import { Alert } from "../../../shared/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../../shared/ui/dialog";
import {
  usePermissions,
  matchPermission,
  useDashboardRoles,
  useCreateDashboardRole,
  useUpdateDashboardRole,
  useDeleteDashboardRole,
  useCreateRoleFromPreset,
  useUpdateDashboardSettings,
  useDashboardAuditLog,
  usePermissionRegistry,
  useRoleMembers,
  useAssignRoleMember,
  useRemoveRoleMember,
} from "../../../features/permissions/hooks/usePermissions";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "../../../shared/ui/tooltip";
import { needsLookupsPermission } from "../../../features/permissions/lookupsWarning";
import { RoleMemberPicker } from "../../../features/permissions/components/RoleMemberPicker";
import { useAuth } from "../../../shared/hooks/useAuth";
import { useMembersByIds } from "../../../shared/hooks/useMembers";
import type { DashboardRole, GuildMember, PermissionModuleView } from "../../../shared/lib/schemas";
import { ROLE_PRESETS } from "@fluxcore/types";
import { formatDate } from "../../../shared/lib/format";

// ─── Main Page ───

export function PermissionsPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation("permissions");
  const { isOwner, can, requirePermissions, isLoading: permLoading } = usePermissions(guildId);
  const { data: roles, isLoading: rolesLoading } = useDashboardRoles(guildId);
  const updateSettings = useUpdateDashboardSettings(guildId);
  const canManageRoles = can("dashboard.roles.manage");
  const canViewAudit = can("dashboard.audit.view");

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [roleDirty, setRoleDirty] = useState(false);
  const { guard, prompt } = useDiscardPrompt(roleDirty);

  const selectedRole = useMemo(
    () => roles?.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const [confirmEnable, setConfirmEnable] = useState(false);

  function setRequirePermissions(next: boolean) {
    updateSettings.mutate(
      { requirePermissions: next },
      {
        onSuccess: () =>
          toast.success(t(next ? "permissionSystem.enabledToast" : "permissionSystem.disabledToast")),
        onError: (err) => toast.error(err.message),
      },
    );
  }

  // Auto-select first role
  useEffect(() => {
    if (!selectedRoleId && roles?.length) {
      setSelectedRoleId(roles[0].id);
    }
  }, [roles, selectedRoleId]);

  if (permLoading || rolesLoading) return <PageSkeleton stats={0} tabCount={3} content="form" />;

  return (
    <div className="space-y-8">
      {prompt}
      <ConfirmDialog
        open={confirmEnable}
        onOpenChange={setConfirmEnable}
        title={t("permissionSystem.enableTitle")}
        description={t("permissionSystem.enableDesc")}
        onConfirm={() => setRequirePermissions(true)}
      />
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          canManageRoles ? (
            <Button onClick={() => guard(() => setShowCreateDialog(true))} size="sm">
              <Icon name="add" size={16} className="me-1" />
              {t("actions.createRole")}
            </Button>
          ) : undefined
        }
      />

      {/* Enable/Disable Toggle */}
      {/* Unknown is not "off": saying so would be a false claim about the server. */}
      {requirePermissions !== undefined && (
        <Card>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="font-medium">{t("permissionSystem.title")}</p>
              <p className="text-sm text-text-muted">
                {t(requirePermissions ? "permissionSystem.active" : "permissionSystem.inactive")}
              </p>
            </div>
            <Switch
              aria-label={t("permissionSystem.title")}
              checked={requirePermissions}
              disabled={!isOwner || updateSettings.isPending}
              onCheckedChange={(checked) => {
                // Turning it on can lock people out, so that way asks first.
                if (checked) setConfirmEnable(true);
                else setRequirePermissions(false);
              }}
            />
          </CardContent>
        </Card>
      )}

      {requirePermissions === false && (
        <div className="rounded-md border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          <Icon name="info" size={16} className="me-2 inline-block align-text-bottom" />
          {t("warning.disabled")}
        </div>
      )}

      <Tabs defaultValue="roles">
        <TabsList>
          <TabsTrigger value="roles">{t("tabs.roles")}</TabsTrigger>
          {canViewAudit && <TabsTrigger value="audit">{t("tabs.auditLog")}</TabsTrigger>}
        </TabsList>

        <TabsContent value="roles" className="mt-6">
          <div className="flex flex-col gap-6 md:flex-row">
            {/* Role List */}
            <div className="w-full shrink-0 space-y-2 md:w-64">
              <p className="section-label text-text-muted">{t("roleList.title")}</p>
              <div className="space-y-1">
                {roles?.map((role) => (
                  <button
                    key={role.id}
                    aria-pressed={selectedRoleId === role.id}
                    onClick={() => {
                      if (role.id !== selectedRoleId) guard(() => setSelectedRoleId(role.id));
                    }}
                    className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-start text-sm transition-colors ${
                      selectedRoleId === role.id
                        ? "bg-surface-high text-text"
                        : "text-text-muted hover:bg-surface-high/50 hover:text-text"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: role.color ?? "#666" }}
                    />
                    <span className="truncate">{role.name}</span>
                    {role.isDefault && (
                      <Badge variant="secondary" className="ms-auto text-xs">
                        {t("roleList.default")}
                      </Badge>
                    )}
                  </button>
                ))}
                {(!roles || roles.length === 0) && (
                  <p className="px-3 py-4 text-center text-xs text-text-muted">
                    {t("roleList.empty")}
                  </p>
                )}
              </div>
              <Separator className="my-3" />
              <PresetDropdown guildId={guildId} />
            </div>

            {/* Role Editor */}
            <div className="min-w-0 flex-1">
              {selectedRole ? (
                <RoleEditor
                  key={selectedRole.id}
                  guildId={guildId}
                  role={selectedRole}
                  onDelete={() => setSelectedRoleId(null)}
                  onDirtyChange={setRoleDirty}
                />
              ) : (
                <div className="flex h-64 items-center justify-center text-sm text-text-muted">
                  {t("roleList.selectHint")}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {canViewAudit && (
          <TabsContent value="audit" className="mt-6">
            <AuditLogTab guildId={guildId} ownOnly={!isOwner} />
          </TabsContent>
        )}
      </Tabs>

      <CreateRoleDialog
        guildId={guildId}
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onCreated={(role) => {
          setSelectedRoleId(role.id);
          setShowCreateDialog(false);
        }}
      />
    </div>
  );
}

// ─── Role Editor ───

function RoleEditor({
  guildId,
  role,
  onDelete,
  onDirtyChange,
}: {
  guildId: string;
  role: DashboardRole;
  onDelete: () => void;
  /** Lets the page ask before another role replaces this one. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation("permissions");
  const { isOwner: currentUserIsOwner, permissions: myPermissions } = usePermissions(guildId);
  const myPermissionSet = useMemo(() => new Set(myPermissions), [myPermissions]);
  const { data: registry = [], isLoading: registryLoading, isError: registryError } = usePermissionRegistry(guildId);
  const updateRole = useUpdateDashboardRole(guildId);
  const deleteRole = useDeleteDashboardRole(guildId);
  const { data: currentUser } = useAuth();
  const {
    data: roleMembers = [],
    isLoading: roleMembersLoading,
    isError: roleMembersError,
  } = useRoleMembers(guildId, role.id);
  const assignMember = useAssignRoleMember(guildId);
  const removeMember = useRemoveRoleMember(guildId);
  const [name, setName] = useState(role.name);
  const [color, setColor] = useState(role.color ?? "#a3a6ff");
  const [isDefault, setIsDefault] = useState(role.isDefault);
  const [permissions, setPermissions] = useState<Set<string>>(new Set(role.permissions));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dirty =
    name !== role.name ||
    color !== (role.color ?? "#a3a6ff") ||
    isDefault !== role.isDefault ||
    !setsEqual(permissions, new Set(role.permissions));

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  function handleSave() {
    updateRole.mutate(
      {
        roleId: role.id,
        data: {
          name: name.trim(),
          color,
          isDefault,
          permissions: [...permissions],
        },
      },
      {
        onSuccess: () => toast.success(t("toast.roleUpdated")),
        onError: (err) => toast.error(err.message),
      },
    );
  }

  function handleDelete() {
    deleteRole.mutate(role.id, {
      onSuccess: () => {
        toast.success(t("toast.roleDeleted"));
        onDelete();
      },
      onError: (err) => toast.error(err.message),
    });
  }

  // A "confirmed identity" is either owner status (self-assignment is a
  // non-issue for the owner — the server never checks it) or a resolved
  // currentUser.userId. `useAuth` is an independent query with no route
  // loader forcing it to resolve before RoleEditor mounts, and — per review
  // — a plain `useQuery` with `retry: false` settles at `isLoading: false,
  // data: undefined` on a non-401 fetch error, same shape as "never fetched
  // yet". So the gate below is NOT "loading vs. not" (that left the errored
  // case open); it is "do we have an id or not" — loading, errored, and a
  // null/undefined body all fail closed identically. Both the disable check
  // and the self-exclusion list derive from this one flag so they cannot
  // drift apart.
  const callerIdKnown = currentUserIsOwner || Boolean(currentUser?.userId);

  // Mirrors the server's assignment gate exactly: against `role.permissions`
  // (the persisted grant), not the locally-edited `permissions` state above —
  // assigning applies immediately and independently of the pending Save.
  const cannotAssignRole =
    !currentUserIsOwner &&
    (!callerIdKnown || !role.permissions.every((p) => matchPermission(myPermissionSet, p)));

  const assignedMemberIds = useMemo(() => roleMembers.map((m) => m.userId), [roleMembers]);

  // Already-assigned members are never offered again; a non-owner caller's
  // own id is excluded too, so the server's self-assign 403 is unreachable
  // here rather than merely explained.
  const addExcludeIds = useMemo(() => {
    const ids = new Set(assignedMemberIds);
    if (!currentUserIsOwner && callerIdKnown && currentUser?.userId) ids.add(currentUser.userId);
    return [...ids];
  }, [assignedMemberIds, currentUserIsOwner, callerIdKnown, currentUser]);

  // assignedBy ids resolve alongside member ids in the same batched lookup —
  // a member and their assigner are both just Discord user ids to resolve.
  const resolveIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of roleMembers) {
      ids.add(m.userId);
      ids.add(m.assignedBy);
    }
    return [...ids];
  }, [roleMembers]);
  const { data: resolvedMembers = [] } = useMembersByIds(guildId, resolveIds);
  const resolvedById = useMemo(() => {
    const map = new Map<string, GuildMember>();
    for (const m of resolvedMembers) map.set(m.id, m);
    return map;
  }, [resolvedMembers]);

  function handleAddMember(member: GuildMember) {
    assignMember.mutate(
      { roleId: role.id, userId: member.id },
      {
        onSuccess: () =>
          toast.success(t("toast.memberAdded", { name: member.displayName })),
        onError: (err) => toast.error(err.message),
      },
    );
  }

  // Matches the automation rule-delete pattern (rules.tsx confirmDelete):
  // the removal itself is not deferred — it fires immediately, like every
  // other action in this section — but the success toast offers Undo, which
  // re-assigns the same role/user pair rather than holding the request back.
  function handleRemoveMember(userId: string, displayName: string) {
    removeMember.mutate(
      { roleId: role.id, userId },
      {
        onSuccess: () =>
          toast.success(t("toast.memberRemoved", { name: displayName }), {
            action: {
              label: t("common:actions.undo"),
              onClick: () => {
                assignMember.mutate(
                  { roleId: role.id, userId },
                  {
                    onSuccess: () =>
                      toast.success(t("toast.memberRestored", { name: displayName })),
                    onError: (err) => toast.error(err.message),
                  },
                );
              },
            },
          }),
        onError: (err) => toast.error(err.message),
      },
    );
  }

  const needsLookups = needsLookupsPermission(permissions);

  // The server refuses to save a role holding anything the caller lacks.
  const canGrant = (key: string) => currentUserIsOwner || matchPermission(myPermissionSet, key);

  const granted = (key: string) => matchPermission(permissions, key);

  /**
   * Taking one permission out of a grant such as "*" or "moderation.*" leaves
   * every other permission it stood for, each on its own.
   */
  function without(keys: string[]): Set<string> {
    const rest = registry.flatMap((m) => m.permissions.map((p) => p.key)).filter(granted);
    return new Set(rest.filter((key) => !keys.includes(key)));
  }

  function togglePermission(key: string) {
    setPermissions(granted(key) ? without([key]) : new Set([...permissions, key]));
  }

  function toggleModule(module: PermissionModuleView, allGranted: boolean) {
    const keys = module.permissions.map((p) => p.key);
    setPermissions(
      allGranted
        ? without(keys)
        : new Set([...[...permissions].filter((key) => !keys.includes(key)), `${module.key}.*`]),
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full"
            style={{ backgroundColor: color }}
          />
          <h3 className="font-label text-lg font-semibold">{role.name}</h3>
          <Badge variant="outline" className="text-xs">
            {t("roleEditor.memberCount", { count: role.memberCount })}
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-danger hover:text-danger"
          onClick={() => setConfirmDelete(true)}
          title={t("roleList.delete")}
          aria-label={t("roleList.delete")}
        >
          <Icon name="delete" size={16} />
        </Button>
      </div>

      {/* Name & Color */}
      <div className="flex gap-4">
        <div className="flex-1 space-y-2">
          <Label htmlFor="permissions-field-1">{t("roleEditor.name")}</Label>
          <Input id="permissions-field-1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={32}
          />
        </div>
        <div className="space-y-2">
          <Label>{t("roleEditor.color")}</Label>
          <ColorPicker aria-label={t("roleEditor.color")} value={color} onChange={setColor} />
        </div>
        <div className="flex items-end gap-2 pb-0.5">
          <Switch id="permissions-field-2" checked={isDefault} onCheckedChange={setIsDefault} />
          <Label htmlFor="permissions-field-2" className="text-sm text-text-muted">{t("roleEditor.defaultRole")}</Label>
        </div>
      </div>

      {needsLookups && (
        <Alert variant="warning" data-testid="lookups-warning" className="mt-2">
          <Icon name="warning" size={16} />
          <div className="flex flex-wrap items-center gap-2">
            <span>{t("roleEditor.lookupsWarning")}</span>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canGrant("dashboard.lookups.view")}
              onClick={() => togglePermission("dashboard.lookups.view")}
            >
              {t("roleEditor.grantLookups")}
            </Button>
          </div>
        </Alert>
      )}

      {/* Permission Grid */}
      <div className="space-y-2">
        <Label>{t("roleEditor.permissions")}</Label>
        <ScrollArea className="h-[400px] rounded-md border border-outline-variant/20 bg-surface-low p-4">
          {registryLoading ? (
            <div className="space-y-6" data-testid="permission-registry-loading">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-5 w-40" />
                  <div className="ms-6 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : registryError ? (
            <Alert variant="destructive" data-testid="permission-registry-error">
              {t("roleEditor.registryError")}
            </Alert>
          ) : registry.length === 0 ? (
            <p
              className="text-sm text-text-muted"
              data-testid="permission-registry-empty"
            >
              {t("roleEditor.registryEmpty")}
            </p>
          ) : (
            <div className="space-y-6">
              {registry.map((mod) => {
                const allGranted = mod.permissions.every((p) => granted(p.key));
                const modLabel = t(mod.labelKey);
                // Ticking adds the whole-module wildcard, which the server checks
                // as a permission of its own. Unticking only takes access away,
                // so it stays possible for everyone.
                const cannotAddModule = !allGranted && !canGrant(`${mod.key}.*`);
                const moduleCheckbox = (
                  <Checkbox
                    checked={allGranted}
                    disabled={cannotAddModule}
                    onCheckedChange={() => toggleModule(mod, allGranted)}
                    aria-label={`${modLabel} — ${t("roleEditor.allBadge")}`}
                  />
                );

                return (
                  <div key={mod.key}>
                    <div className="flex items-center gap-2">
                      {cannotAddModule ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={0} className="inline-flex">
                              {moduleCheckbox}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("roleEditor.cannotGrantTooltip")}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        moduleCheckbox
                      )}
                      <span className="font-label text-sm font-semibold">
                        {modLabel}
                      </span>
                      {allGranted && (
                        <Badge variant="secondary" className="text-xs">
                          {t("roleEditor.allBadge")}
                        </Badge>
                      )}
                    </div>
                    <div className="ms-6 mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {mod.permissions.map((perm) => {
                        const cannotGrant = !canGrant(perm.key);
                        const permLabel = t("roleEditor.permissionLabel", {
                          action: t(perm.actionKey),
                          resource: t(perm.resourceKey),
                        });
                        const checkbox = (
                          <Checkbox
                            checked={granted(perm.key)}
                            disabled={cannotGrant}
                            onCheckedChange={() => togglePermission(perm.key)}
                            className="mt-0.5"
                            aria-label={`${role.name} — ${permLabel}`}
                          />
                        );
                        return (
                          <label
                            key={perm.key}
                            className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-surface-high/50"
                          >
                            {cannotGrant ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span tabIndex={0} className="inline-flex">
                                    {checkbox}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {t("roleEditor.cannotGrantTooltip")}
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              checkbox
                            )}
                            <div>
                              <span className="text-text">{permLabel}</span>
                              <p className="font-mono text-xs text-text-muted">{perm.key}</p>
                              {perm.key === "dashboard.roles.manage" && (
                                <p className="text-xs text-warning">
                                  {t("roleEditor.admissionNote")}
                                </p>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Members — grants/revokes access immediately, independent of Save */}
      <div className="space-y-2">
        <Label>{t("roleEditor.membersSection.title")}</Label>
        {cannotAssignRole ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-flex">
                <RoleMemberPicker
                  guildId={guildId}
                  excludeIds={addExcludeIds}
                  disabled
                  onSelect={handleAddMember}
                />
              </span>
            </TooltipTrigger>
            <TooltipContent>{t("roleEditor.cannotGrantTooltip")}</TooltipContent>
          </Tooltip>
        ) : (
          <RoleMemberPicker
            guildId={guildId}
            excludeIds={addExcludeIds}
            disabled={assignMember.isPending}
            onSelect={handleAddMember}
          />
        )}

        {roleMembersLoading ? (
          <div className="space-y-2" data-testid="role-members-loading">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : roleMembersError ? (
          <Alert variant="destructive" data-testid="role-members-error">
            {t("roleEditor.membersSection.error")}
          </Alert>
        ) : roleMembers.length === 0 ? (
          <p className="text-sm text-text-muted" data-testid="role-members-empty">
            {t("roleEditor.membersSection.empty")}
          </p>
        ) : (
          <ul className="space-y-1.5" data-testid="role-members-list">
            {roleMembers.map((m) => {
              const member = resolvedById.get(m.userId);
              const displayName = member?.displayName ?? m.userId;
              const assignedByName = resolvedById.get(m.assignedBy)?.displayName ?? m.assignedBy;
              const isRemoving =
                removeMember.isPending && removeMember.variables?.userId === m.userId;
              return (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-outline-variant/20 bg-surface-low px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={memberAvatarUrl(m.userId, member?.avatar ?? null)}
                      alt={displayName}
                      className="h-7 w-7 shrink-0 rounded-full"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm text-text">{displayName}</p>
                      <p className="truncate text-xs text-text-muted">
                        {t("roleEditor.membersSection.assignedBy", {
                          name: assignedByName,
                          date: formatDate(m.createdAt),
                        })}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isRemoving}
                    onClick={() => handleRemoveMember(m.userId, displayName)}
                    aria-label={t("roleEditor.membersSection.removeAria", { name: displayName })}
                  >
                    <Icon name="person_remove" size={16} />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <Button onClick={handleSave} disabled={!dirty || updateRole.isPending}>
          {updateRole.isPending ? t("saveButton.saving") : t("saveButton.save")}
        </Button>
      </div>

      {/* Delete Confirm */}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("confirm.deleteTitle", { name: role.name })}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-text-muted">
            {t("confirm.deleteMessage")}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteRole.isPending}
            >
              {deleteRole.isPending ? t("deleteButton.deleting") : t("deleteButton.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Preset Dropdown ───

function PresetDropdown({ guildId }: { guildId: string }) {
  const { t } = useTranslation("permissions");
  const createFromPreset = useCreateRoleFromPreset(guildId);

  function handlePreset(key: string) {
    createFromPreset.mutate(key, {
      onSuccess: () => toast.success(t("presets.createdToast", { name: ROLE_PRESETS[key].name })),
      onError: (err) => toast.error(err.message),
    });
  }

  return (
    <div className="space-y-1">
      <p className="section-label text-text-muted">{t("presets.title")}</p>
      {Object.entries(ROLE_PRESETS).map(([key, preset]) => (
        <button
          key={key}
          onClick={() => handlePreset(key)}
          disabled={createFromPreset.isPending}
          className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-start text-xs text-text-muted transition-colors hover:bg-surface-high/50 hover:text-text"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: preset.color }}
          />
          {preset.name}
        </button>
      ))}
    </div>
  );
}

// ─── Create Role Dialog ───

function CreateRoleDialog({
  guildId,
  open,
  onOpenChange,
  onCreated,
}: {
  guildId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (role: DashboardRole) => void;
}) {
  const { t } = useTranslation("permissions");
  const createRole = useCreateDashboardRole(guildId);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#a3a6ff");

  function handleCreate() {
    createRole.mutate(
      { name: name.trim(), color, permissions: [] },
      {
        onSuccess: (role) => {
          toast.success(t("toast.roleCreated", { name: role.name }));
          setName("");
          onCreated(role);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("createDialog.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="permissions-field-3">{t("createDialog.name")}</Label>
            <Input id="permissions-field-3"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("createDialog.namePlaceholder")}
              maxLength={32}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("createDialog.color")}</Label>
            <ColorPicker aria-label={t("createDialog.color")} value={color} onChange={setColor} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            onClick={handleCreate}
            disabled={!name.trim() || createRole.isPending}
          >
            {createRole.isPending ? t("createButton.creating") : t("createButton.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Audit Log Tab ───

function AuditLogTab({ guildId, ownOnly }: { guildId: string; ownOnly: boolean }) {
  const { t } = useTranslation("permissions");
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch, isFetching } = useDashboardAuditLog(guildId, { page, limit: 25 });

  if (isLoading) return <PageSkeleton stats={0} tabCount={3} content="form" />;

  if (!data) {
    return <LoadError error={error} onRetry={() => void refetch()} isRetrying={isFetching} />;
  }

  // The server only returns a non-owner's own entries, so the list must say so.
  const scopeNote = ownOnly && <p className="text-sm text-text-muted">{t("audit.ownOnly")}</p>;

  if (!data.entries.length) {
    return (
      <div className="space-y-4">
        {scopeNote}
        <div className="flex h-48 items-center justify-center text-sm text-text-muted">
          {t("audit.noEntries")}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {scopeNote}
      <div className="overflow-x-auto rounded-md border border-outline-variant/20">
        <Table className="min-w-lg">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("audit.table.user")}</TableHead>
              <TableHead>{t("audit.table.action")}</TableHead>
              <TableHead>{t("audit.table.target")}</TableHead>
              <TableHead>{t("audit.table.timestamp")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="truncate text-text">{entry.username}</TableCell>
                <TableCell className="truncate font-mono text-xs text-accent">
                  {entry.action}
                </TableCell>
                <TableCell className="truncate text-text-muted">
                  {entry.targetType && (
                    <Badge variant="outline" className="me-1 text-xs">
                      {entry.targetType}
                    </Badge>
                  )}
                  {entry.targetId ?? "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-text-muted">
                  {formatDate(entry.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {data.pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            {t("pagination.previous")}
          </Button>
          <span className="text-xs text-text-muted">
            {t("pagination.page", { current: data.page, total: data.pages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= data.pages}
            onClick={() => setPage((p) => p + 1)}
          >
            {t("pagination.next")}
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Helpers ───

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

function memberAvatarUrl(userId: string, avatar: string | null): string {
  return avatar
    ? `https://cdn.discordapp.com/avatars/${userId}/${avatar}.png?size=64`
    : "https://cdn.discordapp.com/embed/avatars/0.png";
}
