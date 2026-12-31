import type { Guild } from "../lib/schemas";
import { cn } from "../lib/utils";

/** A server's Discord icon, or its first letter when it has none. */
export function GuildIcon({ guild, className }: { guild: Pick<Guild, "id" | "name" | "icon">; className?: string }) {
  if (guild.icon) {
    return (
      <img
        src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`}
        alt=""
        className={cn("shrink-0 border border-outline-variant/10 object-cover", className)}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center border border-outline-variant/10 bg-surface-hover font-bold text-secondary",
        className,
      )}
    >
      {guild.name.charAt(0)}
    </div>
  );
}
