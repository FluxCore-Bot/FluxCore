import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { GuildMember } from "../lib/schemas";
import { DiscordUser } from "./DiscordUser";

interface MemberNameProps {
  guildId: string;
  id: string;
  people: ReadonlyMap<string, GuildMember>;
  showId?: boolean;
}

/** A member's name, which opens everything on record about them. */
export function MemberName({ guildId, id, people, showId }: MemberNameProps) {
  const { t } = useTranslation("common");
  const user = people.get(id);
  return (
    <DiscordUser
      id={id}
      user={user}
      showId={showId}
      wrapName={(name) => (
        <Link
          to="/guild/$guildId/members/$userId"
          params={{ guildId, userId: id }}
          aria-label={t("history.showFor", { name: user?.displayName ?? id })}
          className="rounded-sm text-inherit underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-3"
        >
          {name}
        </Link>
      )}
    />
  );
}
