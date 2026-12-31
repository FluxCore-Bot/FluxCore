import { useChannels } from "../hooks/useChannels";
import { useRoles } from "../hooks/useRoles";

const rawId = (id: string) => <span className="font-mono text-xs">{id}</span>;

/** A channel by name. Deleted ones have no name, so they keep their id. */
export function ChannelName({ guildId, id }: { guildId: string; id: string }) {
  const { data } = useChannels(guildId);
  const name = data?.find((channel) => channel.id === id)?.name;
  return name ? <bdi>#{name}</bdi> : rawId(id);
}

/** A role by name, or its id once it is deleted. */
export function RoleName({ guildId, id }: { guildId: string; id: string }) {
  const { data } = useRoles(guildId);
  const name = data?.find((role) => role.id === id)?.name;
  return name ? <bdi>{name}</bdi> : rawId(id);
}
