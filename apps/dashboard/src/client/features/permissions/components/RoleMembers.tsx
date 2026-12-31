import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DiscordUser } from "../../../shared/components/DiscordUser";
import { Icon } from "../../../shared/components/Icon";
import { useAuth } from "../../../shared/hooks/useAuth";
import { useMembersByIds } from "../../../shared/hooks/useMembers";
import { formatDate } from "../../../shared/lib/format";
import type { DashboardRole } from "../../../shared/lib/schemas";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button";
import { Hint } from "../../../shared/ui/hint";
import { Skeleton } from "../../../shared/ui/skeleton";
import {
  matchPermission,
  useAssignRoleMember,
  usePermissions,
  useRemoveRoleMember,
  useRoleMembers,
} from "../hooks/usePermissions";
import { RoleMemberPicker } from "./RoleMemberPicker";

interface RoleMembersProps {
  guildId: string;
  role: DashboardRole;
  readOnly: boolean;
}

/** Who holds a role. Adding and removing takes effect at once. */
export function RoleMembers({ guildId, role, readOnly }: RoleMembersProps) {
  const { t } = useTranslation(["permissions", "common"]);
  const { isOwner, permissions } = usePermissions(guildId);
  const { data: me } = useAuth();
  const { data: members = [], isLoading, isError } = useRoleMembers(guildId, role.id);
  const assign = useAssignRoleMember(guildId);
  const remove = useRemoveRoleMember(guildId);
  // Whoever added someone is a person to look up, just like the members.
  const { data: people = [] } = useMembersByIds(guildId, [
    ...new Set(members.flatMap((member) => [member.userId, member.assignedBy])),
  ]);
  const find = (id: string) => people.find((person) => person.id === id);

  // The server lets nobody but the owner add themselves, or hand out more than
  // they hold. While it is unknown who is asking, for whatever reason, the
  // answer is no. This looks at the saved role: unsaved ticks do not count.
  const mine = new Set(permissions);
  const blocked = !isOwner && (!me?.userId || !role.permissions.every((key) => matchPermission(mine, key)));
  const hidden = members.map((member) => member.userId);
  if (!isOwner && me?.userId) hidden.push(me.userId);

  const add = (userId: string, message: string) =>
    assign.mutate(
      { roleId: role.id, userId },
      { onSuccess: () => toast.success(message), onError: (err) => toast.error(err.message) },
    );

  const take = (userId: string, name: string) =>
    remove.mutate(
      { roleId: role.id, userId },
      {
        onSuccess: () =>
          toast.success(t("toast.memberRemoved", { name }), {
            action: {
              label: t("common:actions.undo"),
              onClick: () => add(userId, t("toast.memberRestored", { name })),
            },
          }),
        onError: (err) => toast.error(err.message),
      },
    );

  const picker = (
    <RoleMemberPicker
      guildId={guildId}
      excludeIds={hidden}
      disabled={blocked || assign.isPending}
      onSelect={(member) => add(member.id, t("toast.memberAdded", { name: member.displayName }))}
    />
  );

  return (
    <div className="space-y-3">
      {!readOnly &&
        (blocked ? (
          <Hint text={t("roleEditor.cannotGrantTooltip")}>
            <span tabIndex={0} className="inline-flex">
              {picker}
            </span>
          </Hint>
        ) : (
          picker
        ))}

      {isLoading ? (
        <div className="space-y-2" data-testid="role-members-loading">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isError ? (
        <Alert variant="destructive" data-testid="role-members-error">
          {t("roleEditor.membersSection.error")}
        </Alert>
      ) : members.length === 0 ? (
        <p className="text-sm text-text-muted" data-testid="role-members-empty">
          {t("roleEditor.membersSection.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg bg-surface-low glass-edge" data-testid="role-members-list">
          {members.map((member) => {
            const name = find(member.userId)?.displayName ?? member.userId;
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 text-sm">
                <DiscordUser id={member.userId} user={find(member.userId)} />
                <p className="text-text-muted sm:ms-auto">
                  {t("roleEditor.membersSection.assignedBy", {
                    name: find(member.assignedBy)?.displayName ?? member.assignedBy,
                    date: formatDate(member.createdAt),
                  })}
                </p>
                {!readOnly && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                    disabled={remove.isPending && remove.variables?.userId === member.userId}
                    onClick={() => take(member.userId, name)}
                    aria-label={t("roleEditor.membersSection.removeAria", { name })}
                  >
                    <Icon name="person_remove" size={16} />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
