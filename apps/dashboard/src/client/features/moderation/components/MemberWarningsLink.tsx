import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { usePermissions } from "../../permissions/hooks/usePermissions";
import { useWarnings } from "../../warnings/hooks/useWarnings";

/**
 * How many warnings the filtered member has. Warnings are not cases, so without
 * this a member's history here would look complete while leaving them out.
 */
export function MemberWarningsLink({ guildId, userId }: { guildId: string; userId: string }) {
  const { can } = usePermissions(guildId);
  if (!can("moderation.warnings.view")) return null;
  return <WarningCount guildId={guildId} userId={userId} />;
}

function WarningCount({ guildId, userId }: { guildId: string; userId: string }) {
  const { t } = useTranslation("moderation");
  const { data, isError } = useWarnings(guildId, { userId, page: 1, limit: 1 }, false);

  return (
    <Link
      to="/guild/$guildId/warnings"
      params={{ guildId }}
      search={{ user: userId }}
      className="inline-flex items-center gap-2 text-sm text-accent"
    >
      <Icon name="warning" size={16} />
      {t("memberWarnings", { total: data?.total ?? (isError ? "\u2014" : "\u2026") })}
    </Link>
  );
}
