import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../permissions/hooks/usePermissions";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { DetailPanel, Fact, Facts, FullText } from "../../../shared/components/DetailPanel";
import { EmptyState } from "../../../shared/components/EmptyState";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { MemberName } from "../../../shared/components/MemberName";
import { Pagination } from "../../../shared/components/Pagination";
import { usePeople } from "../../../shared/hooks/usePeople";
import { ApiError } from "../../../shared/lib/client";
import { formatDate, formatDateTime } from "../../../shared/lib/format";
import type { Suggestion } from "../../../shared/lib/schemas";
import { Badge, type BadgeProps } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useDeleteSuggestion, useSuggestions } from "../hooks/useSuggestions";
import { DecisionDialog, type Decision } from "./DecisionDialog";

export const SUGGESTIONS_PER_PAGE = 10;

const STATUS_BADGES: Record<string, BadgeProps["variant"]> = {
  pending: "outline",
  approved: "success",
  denied: "destructive",
  implemented: "default",
};
/** "Denied" in the data, "rejected" in the wording. */
const STATUS_LABELS: Record<string, string> = {
  pending: "filter.pending",
  approved: "filter.approved",
  denied: "filter.rejected",
  implemented: "filter.implemented",
};

const DECISIONS = [
  { status: "approved", label: "actions.approve", icon: "check_circle", from: ["pending"], color: "text-success" },
  { status: "denied", label: "actions.reject", icon: "cancel", from: ["pending"], color: "text-danger" },
  { status: "implemented", label: "actions.implement", icon: "task_alt", from: ["pending", "approved"], color: "text-accent" },
];

interface SuggestionListProps {
  guildId: string;
  /** Status to show, or "all". */
  status: string;
  page: number;
  onStatus: (status: string) => void;
  onPage: (page: number) => void;
}

export function SuggestionList({ guildId, status, page, onStatus, onPage }: SuggestionListProps) {
  const { t } = useTranslation(["suggestions", "common"]);
  const canManage = usePermissions(guildId).can("suggestions.list.manage");
  const { data, isLoading } = useSuggestions(guildId, {
    status: status === "all" ? undefined : status,
    page,
    limit: SUGGESTIONS_PER_PAGE,
  });
  const deleteSuggestion = useDeleteSuggestion(guildId);
  const [openId, setOpenId] = useState<number>();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [deleting, setDeleting] = useState<Suggestion | null>(null);

  const suggestions = data?.suggestions ?? [];
  const people = usePeople(guildId, suggestions.map((s) => s.userId));
  const totalPages = data ? Math.max(1, Math.ceil(data.total / SUGGESTIONS_PER_PAGE)) : 1;

  function confirmDelete() {
    if (!deleting) return;
    deleteSuggestion.mutate(deleting.id, {
      onSuccess: () => toast.success(t("toast.deleted")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.actionFailed")),
    });
  }

  const statusBadge = (s: Suggestion) => (
    <Badge variant={STATUS_BADGES[s.status] ?? "outline"}>{t(STATUS_LABELS[s.status] ?? s.status)}</Badge>
  );
  const votes = (s: Suggestion) => (
    <span className="whitespace-nowrap tabular-nums">
      <span className="text-success">+{s.upvotes}</span>
      {" / "}
      <span className="text-danger">-{s.downvotes}</span>
    </span>
  );

  return (
    <div className="space-y-4">
      <Select value={status} onValueChange={onStatus}>
        <SelectTrigger className="w-full pointer-coarse:h-11 sm:w-44" aria-label={t("filter.filterByStatus")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("filter.all")}</SelectItem>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {t(label)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isLoading ? (
        <TableSkeleton columns={6} />
      ) : suggestions.length === 0 ? (
        <EmptyState
          icon="lightbulb"
          title={status === "all" ? t("empty") : t("common:empty.noResults")}
          description={status === "all" ? t("subtitle") : undefined}
        />
      ) : (
        <ListTable>
          <TableHeader>
            <TableRow>
              <TableHead>{t("table.id")}</TableHead>
              <TableHead>{t("table.content")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("table.author")}</TableHead>
              <TableHead>{t("table.status")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.votes")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("table.date")}</TableHead>
              {canManage && (
                <TableHead className="hidden md:table-cell">
                  <span className="sr-only">{t("actions.approve")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {suggestions.map((s) => (
              <ListRow key={s.id} open={s.id === openId} onOpen={() => setOpenId(s.id)}>
                <TableCell>
                  <OpenButton open={s.id === openId} onOpen={() => setOpenId(s.id)} label={t("details", { id: s.id })}>
                    #{s.id}
                  </OpenButton>
                </TableCell>
                <TableCell className="w-full min-w-40">
                  <p dir="auto" className="line-clamp-2 wrap-break-word">
                    {s.content}
                  </p>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <MemberName guildId={guildId} id={s.userId} people={people} />
                </TableCell>
                <TableCell>{statusBadge(s)}</TableCell>
                <TableCell className="hidden md:table-cell">{votes(s)}</TableCell>
                <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
                  {formatDate(s.createdAt)}
                </TableCell>
                {canManage && (
                  <TableCell className="hidden md:table-cell">
                    <div className="flex justify-end gap-1">
                      {DECISIONS.filter((d) => d.from.includes(s.status)).map((d) => (
                        <Button
                          key={d.status}
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11"
                          onClick={() => setDecision({ suggestion: s, status: d.status, label: t(d.label) })}
                          title={t(d.label)}
                          aria-label={`${t(d.label)} #${s.id}`}
                        >
                          <Icon name={d.icon} size={16} className={d.color} />
                        </Button>
                      ))}
                    </div>
                  </TableCell>
                )}
              </ListRow>
            ))}
          </TableBody>
        </ListTable>
      )}

      <Pagination page={page} totalPages={totalPages} onPage={onPage} />

      <DetailPanel
        item={suggestions.find((s) => s.id === openId)}
        items={suggestions}
        onOpen={(s) => setOpenId(s.id)}
        onClose={() => setOpenId(undefined)}
        title={(s) => t("details", { id: s.id })}
        footer={(s) =>
          canManage && (
            <>
              {DECISIONS.filter((d) => d.from.includes(s.status)).map((d) => (
                <Button
                  key={d.status}
                  variant="secondary"
                  size="sm"
                  className="pointer-coarse:h-11"
                  onClick={() => setDecision({ suggestion: s, status: d.status, label: t(d.label) })}
                >
                  <Icon name={d.icon} size={16} className={d.color} />
                  {t(d.label)}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:text-danger pointer-coarse:h-11"
                onClick={() => setDeleting(s)}
                disabled={deleteSuggestion.isPending}
              >
                <Icon name="delete" size={16} />
                {t("actions.delete")}
              </Button>
            </>
          )
        }
      >
        {(s) => (
          <>
            {statusBadge(s)}
            <Facts>
              <Fact label={t("table.content")}>
                <FullText>{s.content}</FullText>
              </Fact>
              <Fact label={t("table.author")}>
                <MemberName guildId={guildId} id={s.userId} people={people} showId />
              </Fact>
              <Fact label={t("table.votes")}>{votes(s)}</Fact>
              <Fact label={t("table.date")}>{formatDateTime(s.createdAt)}</Fact>
              {s.statusReason && (
                <Fact label={t("common:labels.reason")}>
                  <FullText>{s.statusReason}</FullText>
                </Fact>
              )}
            </Facts>
          </>
        )}
      </DetailPanel>

      <DecisionDialog guildId={guildId} decision={decision} onClose={() => setDecision(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title={t("actions.delete")}
        description={t("confirmDelete")}
        confirmLabel={t("common:actions.delete")}
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  );
}
