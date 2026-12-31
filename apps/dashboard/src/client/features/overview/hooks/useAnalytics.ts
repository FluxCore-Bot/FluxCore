import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../shared/lib/client";
import { shouldShowPageError } from "../../../shared/lib/queryErrors";
import { AnalyticsResponseSchema, type AnalyticsResponse } from "../../../shared/lib/schemas";

export function useAnalytics(
  guildId: string,
  days: number = 7,
  throwOnError?: false,
) {
  return useQuery<AnalyticsResponse>({
    queryKey: ["guilds", guildId, "actions", "analytics", { days }],
    throwOnError: throwOnError ?? shouldShowPageError,
    queryFn: async () => {
      const data = await apiFetch<unknown>(
        `/api/guilds/${guildId}/actions/analytics?days=${days}`,
      );
      return AnalyticsResponseSchema.parse(data);
    },
    enabled: Boolean(guildId),
    // Another period keeps the last figures on screen; another server does not.
    placeholderData: (previous, query) => (query?.queryKey[1] === guildId ? previous : undefined),
  });
}
