import type { ErrorComponentProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { EmptyState } from "./EmptyState";

/**
 * Shown in place of a page that crashed. Each route has its own boundary, so
 * the sidebar and header stay up and the rest of the dashboard still works.
 */
export function PageError({ reset }: ErrorComponentProps) {
  const { t } = useTranslation("common");
  return (
    <div role="alert">
      <EmptyState
        icon="error"
        title={t("accessibility.error")}
        action={<Button onClick={reset}>{t("actions.retry")}</Button>}
      />
    </div>
  );
}
