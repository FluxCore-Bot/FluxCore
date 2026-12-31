import { useEffect, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { EmptyState } from "./EmptyState";
import { LoadError } from "./LoadError";

/** Forget failed loads nobody is showing, so the next visit asks again. */
function forgetFailedQueries(queryClient: QueryClient) {
  queryClient.removeQueries({
    type: "inactive",
    predicate: (query) => query.state.status === "error" && query.state.data === undefined,
  });
}

/**
 * Shown in place of a page that failed to load or crashed. Each route has its
 * own boundary, so the sidebar and header stay up and the rest of the
 * dashboard still works.
 */
export function PageError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  // Read once: the failed query is forgotten when this page is left or retried.
  const [failedToLoad] = useState(() =>
    queryClient.getQueryCache().getAll().some((query) => query.state.error === error),
  );

  useEffect(() => () => forgetFailedQueries(queryClient), [queryClient]);

  const retry = () => {
    forgetFailedQueries(queryClient);
    reset();
  };

  if (failedToLoad) return <LoadError error={error} onRetry={retry} />;

  return (
    <div role="alert">
      <EmptyState
        icon="error"
        title={t("accessibility.error")}
        action={<Button onClick={retry}>{t("actions.retry")}</Button>}
      />
    </div>
  );
}
