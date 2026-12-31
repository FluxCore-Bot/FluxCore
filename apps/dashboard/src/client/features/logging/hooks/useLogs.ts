import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../shared/lib/client";
import { ActionLogPageSchema, type ActionLogPage } from "../../../shared/lib/schemas";

export interface ActionLogFilters {
  /** Part of a rule's name. */
  ruleName?: string;
  /** How far back to look. */
  hours: number;
  page: number;
  limit: number;
}

export function useLogs(guildId: string, { ruleName, hours, page, limit }: ActionLogFilters) {
  return useQuery<ActionLogPage>({
    queryKey: ["guilds", guildId, "actions", "logs", { ruleName, hours, page, limit }],
    meta: { errors: "self" },
    queryFn: async () => {
      const params = new URLSearchParams({
        since: new Date(Date.now() - hours * 3_600_000).toISOString(),
        page: String(page),
        limit: String(limit),
      });
      if (ruleName) params.set("ruleName", ruleName);
      const data = await apiFetch<unknown>(`/api/guilds/${guildId}/actions/logs?${params}`);
      return ActionLogPageSchema.parse(data);
    },
    // Keep the rows on screen while the next page or search loads.
    placeholderData: keepPreviousData,
  });
}
