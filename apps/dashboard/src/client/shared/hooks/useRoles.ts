import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/client";
import { RoleListSchema, type Role } from "../lib/schemas";

export function useRoles(guildId: string, options?: { enabled?: boolean }) {
  return useQuery<Role[]>({
    queryKey: ["guilds", guildId, "roles"],
    meta: { errors: "self" },
    queryFn: async () => {
      const data = await apiFetch<unknown>(`/api/guilds/${guildId}/roles`);
      return RoleListSchema.parse(data);
    },
    staleTime: 2 * 60 * 1000, // 2 minutes (server caches for 60s)
    enabled: options?.enabled ?? true,
  });
}
