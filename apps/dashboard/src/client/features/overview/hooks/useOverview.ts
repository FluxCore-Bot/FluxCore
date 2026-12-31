import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "../../../shared/lib/client";

const Count = z.number().nullable();
const OverviewSchema = z.object({
  openTickets: Count,
  pendingSuggestions: Count,
  recentCases: Count,
  recentWarnings: Count,
  securityEvents: Count,
  failedRules: Count,
  lockdownActive: z.boolean().nullable(),
});
export type Overview = z.infer<typeof OverviewSchema>;

export function useOverview(guildId: string) {
  return useQuery<Overview>({
    queryKey: ["guilds", guildId, "overview"],
    queryFn: async () => OverviewSchema.parse(await apiFetch<unknown>(`/api/guilds/${guildId}/overview`)),
  });
}
