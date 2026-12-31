import { useMemo } from "react";
import type { GuildMember } from "../lib/schemas";
import { useMembersByIds } from "./useMembers";

/** Look up the people behind some ids. Ids nobody matches are absent. */
export function usePeople(
  guildId: string,
  ids: (string | null | undefined)[],
): ReadonlyMap<string, GuildMember> {
  const { data } = useMembersByIds(guildId, ids.filter((id): id is string => Boolean(id)));
  return useMemo(() => new Map((data ?? []).map((person) => [person.id, person])), [data]);
}
