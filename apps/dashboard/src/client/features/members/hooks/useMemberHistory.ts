import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "../../../shared/lib/client";

const Total = z.number().nullable();
export const MemberHistorySchema = z.object({
  entries: z.array(
    z.object({
      key: z.string(),
      kind: z.enum(["cases", "warnings", "logs", "security"]),
      type: z.string(),
      number: z.number().optional(),
      moderatorId: z.string().optional(),
      reason: z.string().optional(),
      at: z.string(),
    }),
  ),
  totals: z.object({ cases: Total, warnings: Total, logs: Total, security: Total }),
});
export type MemberHistory = z.infer<typeof MemberHistorySchema>;
export type MemberHistoryEntry = MemberHistory["entries"][number];

export function useMemberHistory(guildId: string, userId: string) {
  return useQuery<MemberHistory>({
    queryKey: ["guilds", guildId, "member-history", userId],
    queryFn: async () => {
      const data = await apiFetch<unknown>(`/api/guilds/${guildId}/members/${userId}/history`);
      return MemberHistorySchema.parse(data);
    },
  });
}
