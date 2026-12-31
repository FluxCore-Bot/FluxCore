import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { isForbidden } from "../lib/queryErrors";
import { EmptyState } from "./EmptyState";
import { Icon } from "./Icon";

interface LoadErrorProps {
  error: unknown;
  onRetry: () => void;
  isRetrying?: boolean;
}

/** Stands in for data that could not be shown: no permission, or a failed load. */
export function LoadError({ error, onRetry, isRetrying }: LoadErrorProps) {
  const { t } = useTranslation("common");

  if (isForbidden(error)) {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-surface-low p-6 text-sm text-text-muted glass-edge">
        <Icon name="lock" size={20} className="shrink-0" />
        <p>{t("load.noAccess")}</p>
      </div>
    );
  }

  return (
    <div role="alert">
      <EmptyState
        icon="error"
        title={t("load.title")}
        description={t("load.desc")}
        action={
          <Button onClick={onRetry} disabled={isRetrying}>
            {t("actions.retry")}
          </Button>
        }
      />
    </div>
  );
}
