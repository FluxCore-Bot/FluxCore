import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import type { PermissionModuleView } from "../../../shared/lib/schemas";
import { Checkbox } from "../../../shared/ui/checkbox";
import { Hint } from "../../../shared/ui/hint";
import { matchPermission } from "../hooks/usePermissions";

interface PermissionGridProps {
  roleName: string;
  registry: PermissionModuleView[];
  permissions: string[];
  onChange: (permissions: string[]) => void;
  /** The server refuses a role holding anything the person saving it lacks. */
  canGrant: (key: string) => boolean;
}

/** Everything a role can allow, one row per part of the dashboard. */
export function PermissionGrid({ roleName, registry, permissions, onChange, canGrant }: PermissionGridProps) {
  const { t } = useTranslation("permissions");
  const held = new Set(permissions);
  const granted = (key: string) => matchPermission(held, key);

  /**
   * Taking one permission out of a grant such as "*" or "moderation.*" leaves
   * every other permission it stood for, each on its own.
   */
  function without(keys: string[]) {
    const rest = registry.flatMap((module) => module.permissions.map((p) => p.key)).filter(granted);
    return rest.filter((key) => !keys.includes(key));
  }

  function toggleModule(module: PermissionModuleView, all: boolean) {
    const keys = module.permissions.map((p) => p.key);
    onChange(all ? without(keys) : [...permissions.filter((key) => !keys.includes(key)), `${module.key}.*`]);
  }

  /** Says why a box is greyed out. The wrapper takes the focus a disabled box cannot. */
  const explained = (box: ReactElement, blocked: boolean) =>
    blocked ? (
      <Hint text={t("roleEditor.cannotGrantTooltip")}>
        <span tabIndex={0} className="inline-flex">
          {box}
        </span>
      </Hint>
    ) : (
      box
    );

  return (
    <ul className="divide-y divide-border rounded-lg bg-surface-low glass-edge">
      {registry.map((module) => {
        const count = module.permissions.filter((p) => granted(p.key)).length;
        const all = count === module.permissions.length;
        const label = t(module.labelKey);
        // Ticking adds the whole-module wildcard, which the server checks as a
        // permission of its own. Unticking only takes access away, so it stays
        // possible for everyone.
        const blocked = !all && !canGrant(`${module.key}.*`);
        return (
          <li key={module.key} className="grid gap-x-6 gap-y-2 p-4 lg:grid-cols-[11rem_minmax(0,1fr)]">
            <div className="flex items-start gap-2 text-sm font-medium">
              {explained(
                <Checkbox
                  checked={all || (count > 0 && "indeterminate")}
                  disabled={blocked}
                  onCheckedChange={() => toggleModule(module, all)}
                  className="mt-0.5"
                  aria-label={`${label} \u2014 ${t("roleEditor.allBadge")}`}
                />,
                blocked,
              )}
              <span>{label}</span>
            </div>
            <div className="grid gap-x-4 max-lg:ms-6 sm:grid-cols-2">
              {module.permissions.map((permission) => {
                const name = t("roleEditor.permissionLabel", {
                  action: t(permission.actionKey),
                  resource: t(permission.resourceKey),
                });
                return (
                  <label
                    key={permission.key}
                    className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-high"
                  >
                    {explained(
                      <Checkbox
                        checked={granted(permission.key)}
                        disabled={!canGrant(permission.key)}
                        onCheckedChange={() =>
                          onChange(
                            granted(permission.key) ? without([permission.key]) : [...permissions, permission.key],
                          )
                        }
                        className="mt-0.5"
                        aria-label={`${roleName} \u2014 ${name}`}
                      />,
                      !canGrant(permission.key),
                    )}
                    <div className="min-w-0">
                      <span>{name}</span>
                      {/* A page someone is kept out of names the permission this way. */}
                      <p className="font-mono text-xs break-all text-text-muted">{permission.key}</p>
                      {permission.key === "dashboard.roles.manage" && (
                        <p className="text-xs text-warning">{t("roleEditor.admissionNote")}</p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
