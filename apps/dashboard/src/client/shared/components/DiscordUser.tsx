import type { GuildMember } from "../lib/schemas";

interface DiscordUserProps {
  id: string;
  /** The resolved person, or undefined while loading or if nobody matches. */
  user: GuildMember | undefined;
  /** Show the id under the name, for matching against Discord. */
  showId?: boolean;
}

/** A person as Discord shows them, falling back to the raw id. */
export function DiscordUser({ id, user, showId = false }: DiscordUserProps) {
  if (!user) return <span className="font-mono text-xs select-all">{id}</span>;

  const avatar = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`
    : "https://cdn.discordapp.com/embed/avatars/0.png";
  return (
    <span className="flex min-w-0 items-center gap-3">
      <img
        src={avatar}
        alt=""
        width={28}
        height={28}
        loading="lazy"
        className="h-7 w-7 shrink-0 rounded-full bg-surface-high"
      />
      <span className="min-w-0">
        <span className="block max-w-40 truncate font-medium text-text" title={`@${user.username}`}>
          <bdi>{user.displayName}</bdi>
        </span>
        {showId && (
          <span className="block font-mono text-xs text-text-muted select-all">{id}</span>
        )}
      </span>
    </span>
  );
}
