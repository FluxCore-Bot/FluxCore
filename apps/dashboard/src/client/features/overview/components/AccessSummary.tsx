import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../shared/ui/badge";
import { Icon } from "../../../shared/components/Icon";
import { navItems } from "../../../shared/lib/navigation";
import { usePermissions } from "../../permissions/hooks/usePermissions";

/**
 * Landing content for someone whose access is delegated: overview analytics are
 * permission-gated, so without them the page would otherwise be empty. Shows
 * what they can actually open, and which dashboard roles got them here.
 */
export function AccessSummary({ guildId }: { guildId: string }) {
  const { t } = useTranslation(["overview", "common"]);
  const { can, roles } = usePermissions(guildId);

  const available = navItems.filter(
    (item) => item.permission && can(item.permission),
  );

  return (
    <section aria-labelledby="access-title" data-testid="access-summary">
      <h2 id="access-title" className="text-base font-semibold">{t("overview:access.title")}</h2>
      <p className="mt-1 text-sm text-text-muted">{t("overview:access.subtitle")}</p>

      {roles.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1">
          {roles.map((role) => (
            <Badge key={role.id} variant="outline">
              {role.name}
            </Badge>
          ))}
        </div>
      )}

      {available.length === 0 ? (
        <p className="mt-4 text-sm text-text-muted">{t("overview:access.empty")}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {available.map((item) => (
            <li key={item.path}>
              <Link
                to={item.path}
                params={{ guildId }}
                className="flex items-center gap-3 rounded-lg bg-surface-low px-4 py-3 text-sm text-text transition-colors glass-edge hover:bg-surface-high hover:no-underline"
              >
                <Icon name={item.icon} size={18} />
                {t(`common:${item.i18nKey}`)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
