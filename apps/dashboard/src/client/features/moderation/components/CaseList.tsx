import { useTranslation } from "react-i18next";
import { CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import { Icon } from "../../../shared/components/Icon";
import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import type { GuildMember, ModCase } from "../../../shared/lib/schemas";
import { Button } from "../../../shared/ui/button";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { CaseCard, CaseRow } from "./CaseRow";

interface CaseListProps {
  /** Undefined while the first page loads. */
  cases: ModCase[] | undefined;
  /** True while these rows are from the previous page or filter. */
  stale: boolean;
  people: ReadonlyMap<string, GuildMember>;
  canManage: boolean;
  filtered: boolean;
  filteredUser: string | undefined;
  order: "asc" | "desc";
  onOrderChange: (order: "asc" | "desc") => void;
  onClearFilters: () => void;
  onShowMember: (userId: string) => void;
  /** The case whose details are showing. */
  openCase: ModCase | undefined;
  onOpen: (modCase: ModCase) => void;
  onEdit: (modCase: ModCase) => void;
  onDelete: (modCase: ModCase) => void;
}

export function CaseList({
  cases,
  stale,
  filtered,
  order,
  onOrderChange,
  onClearFilters,
  openCase,
  ...row
}: CaseListProps) {
  const { t } = useTranslation("moderation");
  // Beside the sidebar, the table only fits from 1280px. Below that it would
  // scroll sideways and hide who a case is about.
  const narrow = useMediaQuery("(max-width: 1279px)");
  const columns = row.canManage ? 7 : 6;

  if (!cases) return <TableSkeleton rows={CASES_PER_PAGE} columns={narrow ? 3 : columns} />;

  if (cases.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-border px-6 py-16 text-center">
        <Icon name="gavel" size={48} className="text-text-muted" />
        <div className="max-w-md">
          <p className="font-medium text-text">{t(filtered ? "table.noCases" : "empty.title")}</p>
          <p className="mt-1 text-sm text-text-muted">
            {t(filtered ? "table.noCasesDesc" : "empty.desc")}
          </p>
        </div>
        {filtered && (
          <Button variant="outline" onClick={onClearFilters}>
            {t("filter.clear")}
          </Button>
        )}
      </div>
    );
  }

  const busy = { "aria-busy": stale, className: stale ? "opacity-60" : "" };

  if (narrow) {
    return (
      <ul {...busy} className={`space-y-3 transition-opacity ${busy.className}`}>
        {cases.map((modCase) => (
          <CaseCard key={modCase.id} modCase={modCase} open={modCase === openCase} {...row} />
        ))}
      </ul>
    );
  }

  return (
    <div
      {...busy}
      className={`overflow-x-auto rounded-lg bg-surface-low glass-edge transition-opacity ${busy.className}`}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{t("table.id")}</TableHead>
            <TableHead className="px-3">{t("table.action")}</TableHead>
            <TableHead className="px-3">{t("table.target")}</TableHead>
            <TableHead className="px-3">{t("table.moderator")}</TableHead>
            <TableHead className="px-3">{t("table.reason")}</TableHead>
            <TableHead className="px-3" aria-sort={order === "asc" ? "ascending" : "descending"}>
              <button
                type="button"
                onClick={() => onOrderChange(order === "asc" ? "desc" : "asc")}
                className="inline-flex items-center gap-1 rounded-sm hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("table.date")}
                <Icon
                  name="expand_more"
                  size={14}
                  className={order === "asc" ? "rotate-180" : ""}
                />
              </button>
            </TableHead>
            {row.canManage && <TableHead className="px-3">
                <span className="sr-only">{t("table.controls")}</span>
              </TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {cases.map((modCase) => (
            <CaseRow key={modCase.id} modCase={modCase} open={modCase === openCase} {...row} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
