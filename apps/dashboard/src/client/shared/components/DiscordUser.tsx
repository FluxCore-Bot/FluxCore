import type { ReactNode } from "react";
import type { GuildMember } from "../lib/schemas";
import { Hint } from "../ui/hint";

interface DiscordUserProps {
  id: string;
  /** The resolved person, or undefined while loading or if nobody matches. */
  user: GuildMember | undefined;
  /** Show the id under the name, for matching against Discord. */
  showId?: boolean;
  /** Turns the name into a button. The label must say what it does, and to whom. */
  action?: { label: string; onClick: () => void };
  /** Wraps the name, e.g. in a link. Used instead of `action`. */
  wrapName?: (name: ReactNode) => ReactNode;
}

/** A person as Discord shows them, falling back to the raw id. */
export function DiscordUser({ id, user, showId = false, action, wrapName }: DiscordUserProps) {
  const clickable = (name: ReactNode) =>
    wrapName ? (
      wrapName(name)
    ) : action ? (
      <button
        type="button"
        onClick={action.onClick}
        aria-label={action.label}
        className="max-w-full truncate rounded-sm text-start pointer-coarse:py-3 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {name}
      </button>
    ) : (
      name
    );

  if (!user) return <span className="font-mono text-xs select-all">{clickable(id)}</span>;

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
        // max-w-none: otherwise Firefox and Safari leave the picture out when
        // sizing a table column, and the name runs into the next one.
        className="h-7 w-7 max-w-none shrink-0 rounded-full bg-surface-high"
      />
      {/* Capped by max-w-40 below, so it never needs to shrink. */}
      <span className="shrink-0">
        <Hint text={`@${user.username}`}><span className="block w-max max-w-40 truncate font-medium text-text">
          {clickable(<bdi>{user.displayName}</bdi>)}
        </span></Hint>
        {showId && (
          <span className="block font-mono text-xs text-text-muted select-all">{id}</span>
        )}
      </span>
    </span>
  );
}
