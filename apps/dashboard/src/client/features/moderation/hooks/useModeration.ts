import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiFetch } from "../../../shared/lib/client";
import {
  ModCaseListSchema,
  ModCaseSchema,
  ModCaseStatsSchema,
  ModSettingsSchema,
  type ModCase,
  type ModCaseStats,
  type ModSettings,
} from "../../../shared/lib/schemas";

export interface ModCaseFilters {
  userId?: string;
  moderatorId?: string;
  action?: string;
  /** ISO time, inclusive. */
  from?: string;
  /** ISO time, exclusive. */
  to?: string;
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

/** A refusal will not change on a second try; anything else gets one retry. */
function retryUnlessForbidden(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status === 403) return false;
  return failureCount < 1;
}

export function useModCases(guildId: string, filters?: ModCaseFilters) {
  return useQuery({
    queryKey: ["guilds", guildId, "mod-cases", filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters ?? {})) {
        if (value !== undefined) params.set(key, String(value));
      }
      const qs = params.toString();
      const data = await apiFetch<unknown>(
        `/api/guilds/${guildId}/cases${qs ? `?${qs}` : ""}`,
      );
      return ModCaseListSchema.parse(data);
    },
    retry: retryUnlessForbidden,
    // Keep the rows on screen while the next page or filter loads.
    placeholderData: keepPreviousData,
  });
}

/** Guild-wide totals. Nested under "mod-cases" so case mutations refresh it. */
export function useModCaseStats(guildId: string) {
  return useQuery<ModCaseStats>({
    queryKey: ["guilds", guildId, "mod-cases", "stats"],
    queryFn: async () => {
      const data = await apiFetch<unknown>(`/api/guilds/${guildId}/cases/stats`);
      return ModCaseStatsSchema.parse(data);
    },
    retry: retryUnlessForbidden,
  });
}

export function useModCase(guildId: string, caseId: number | null) {
  return useQuery<ModCase>({
    queryKey: ["guilds", guildId, "mod-cases", caseId],
    queryFn: async () => {
      const data = await apiFetch<unknown>(
        `/api/guilds/${guildId}/cases/${caseId}`,
      );
      return ModCaseSchema.parse(data);
    },
    enabled: caseId !== null,
  });
}

export function useDeleteModCase(guildId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (caseId: number) => {
      await apiFetch(`/api/guilds/${guildId}/cases/${caseId}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["guilds", guildId, "mod-cases"],
      });
    },
  });
}

export function useUpdateModCase(guildId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ caseId, reason }: { caseId: number; reason: string }) => {
      return apiFetch<ModCase>(
        `/api/guilds/${guildId}/cases/${caseId}`,
        {
          method: "PUT",
          body: JSON.stringify({ reason }),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["guilds", guildId, "mod-cases"],
      });
    },
  });
}

export function useModSettings(guildId: string) {
  return useQuery<ModSettings>({
    queryKey: ["guilds", guildId, "mod-settings"],
    queryFn: async () => {
      const data = await apiFetch<unknown>(
        `/api/guilds/${guildId}/mod-settings`,
      );
      return ModSettingsSchema.parse(data);
    },
    retry: retryUnlessForbidden,
  });
}

export function useUpdateModSettings(guildId: string) {
  const queryClient = useQueryClient();
  const queryKey = ["guilds", guildId, "mod-settings"];
  return useMutation({
    mutationFn: async (data: Partial<Omit<ModSettings, "guildId">>) => {
      return apiFetch<ModSettings>(
        `/api/guilds/${guildId}/mod-settings`,
        {
          method: "PUT",
          body: JSON.stringify(data),
        },
      );
    },
    // Show the change at once, and put it back if the server refuses.
    onMutate: async (data) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ModSettings>(queryKey);
      if (previous) queryClient.setQueryData<ModSettings>(queryKey, { ...previous, ...data });
      return { previous };
    },
    onError: (_error, _data, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
