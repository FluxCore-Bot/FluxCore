import { useQuery } from "@tanstack/react-query";

interface BotInfo {
  clientId: string;
  inviteUrl: string;
  latency: number | null;
  /** Address of the documentation site, or null if none is hosted. */
  docsUrl: string | null;
}

export function useBotInfo() {
  return useQuery<BotInfo>({
    queryKey: ["bot-info"],
    meta: { errors: "self" },
    queryFn: async () => {
      const res = await fetch("/api/bot-info");
      return res.json();
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}
