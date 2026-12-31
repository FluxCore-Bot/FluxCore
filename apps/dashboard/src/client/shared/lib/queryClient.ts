import { QueryClient } from "@tanstack/react-query";
import { shouldRetryQuery, shouldShowPageError } from "./queryErrors";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetryQuery,
        // Offline requests should fail and say so, not wait silently.
        networkMode: "always",
        throwOnError: shouldShowPageError,
      },
    },
  });
}
