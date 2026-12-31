import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";

interface PaginationProps {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}

/** Moves through a list page by page. Nothing at all when there is one page. */
export function Pagination({ page, totalPages, onPage }: PaginationProps) {
  const { t } = useTranslation("common");
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-3">
      <Button
        variant="outline"
        size="sm"
        className="pointer-coarse:h-11"
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
      >
        {t("pagination.previous")}
      </Button>
      <span className="text-sm text-text-muted tabular-nums" aria-live="polite">
        {t("pagination.page", { page, total: totalPages })}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="pointer-coarse:h-11"
        onClick={() => onPage(page + 1)}
        disabled={page >= totalPages}
      >
        {t("pagination.next")}
      </Button>
    </div>
  );
}
