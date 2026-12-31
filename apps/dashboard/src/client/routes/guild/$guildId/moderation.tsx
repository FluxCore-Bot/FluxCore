import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CASES_PER_PAGE } from "@fluxcore/systems/moderation/constants";
import { CaseFilters } from "../../../features/moderation/components/CaseFilters";
import { CaseList } from "../../../features/moderation/components/CaseList";
import { CasePanel } from "../../../features/moderation/components/CasePanel";
import { DeleteCaseDialog } from "../../../features/moderation/components/DeleteCaseDialog";
import { EditCaseDialog } from "../../../features/moderation/components/EditCaseDialog";
import { MemberWarningsLink } from "../../../features/moderation/components/MemberWarningsLink";
import { ModerationSettings } from "../../../features/moderation/components/ModerationSettings";
import {
  useDeleteModCase,
  useModCases,
  useModCaseStats,
  useUpdateModCase,
} from "../../../features/moderation/hooks/useModeration";
import {
  hasFilters,
  toApiFilters,
  type CaseSearch,
} from "../../../features/moderation/lib/caseSearch";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { Icon } from "../../../shared/components/Icon";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { useBotInfo } from "../../../shared/hooks/useBotInfo";
import { useMembersByIds } from "../../../shared/hooks/useMembers";
import { ApiError } from "../../../shared/lib/client";
import type { ModCase } from "../../../shared/lib/schemas";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

const ROUTE = "/guild/$guildId/moderation";

export function ModerationPage() {
  const { t } = useTranslation("moderation");
  const { guildId } = useParams({ from: ROUTE });
  const { tab } = useSearch({ from: ROUTE });
  const navigate = useNavigate({ from: ROUTE });
  const { can } = usePermissions(guildId);
  const { data: botInfo } = useBotInfo();
  const { data: stats, isError: statsFailed } = useModCaseStats(guildId);

  // A total we could not load is unknown, never zero.
  const statValue = (value: number | undefined) => value ?? (statsFailed ? "\u2014" : "...");
  const showTabs = can("moderation.settings.manage") || tab === "settings";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          botInfo?.docsUrl && (
            <Button asChild variant="outline" size="sm" className="pointer-coarse:h-11">
              <a
                href={`${botInfo.docsUrl}/guide/features/moderation`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="help" size={16} />
                {t("landing:footer.links.documentation")}
              </a>
            </Button>
          )
        }
      />

      <Tabs
        value={tab ?? "cases"}
        onValueChange={(value) =>
          void navigate({
            search: (prev) => ({ ...prev, tab: value === "settings" ? "settings" : undefined }),
          })
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          {showTabs && (
            <TabsList>
              <TabsTrigger value="cases">{t("cases")}</TabsTrigger>
              <TabsTrigger value="settings">{t("settings.title")}</TabsTrigger>
            </TabsList>
          )}
          <StatLine
            stats={[
              { label: t("stats.totalCases"), value: statValue(stats?.total) },
              { label: t("stats.activeTempbans"), value: statValue(stats?.activeTempbans) },
              { label: t("stats.last24h"), value: statValue(stats?.last24h) },
            ]}
          />
        </div>
        <TabsContent value="cases" className="mt-4">
          <h2 className="sr-only">{t("cases")}</h2>
          <Cases guildId={guildId} />
        </TabsContent>
        <TabsContent value="settings" className="mt-4">
          <h2 className="sr-only">{t("settings.title")}</h2>
          <ModerationSettings guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Cases({ guildId }: { guildId: string }) {
  const { t } = useTranslation("moderation");
  const search = useSearch({ from: ROUTE });
  const navigate = useNavigate({ from: ROUTE });
  const { can } = usePermissions(guildId);
  const [editingCase, setEditingCase] = useState<ModCase | null>(null);
  const [deletingCase, setDeletingCase] = useState<ModCase | null>(null);
  const [openId, setOpenId] = useState<number>();
  const listRef = useRef<HTMLDivElement>(null);

  const { data, error, isFetching, isPlaceholderData, refetch } = useModCases(
    guildId,
    toApiFilters(search, CASES_PER_PAGE),
  );
  const deleteMutation = useDeleteModCase(guildId);
  const updateMutation = useUpdateModCase(guildId);

  const { data: people = [] } = useMembersByIds(
    guildId,
    (data?.cases ?? []).flatMap((c) => [
      c.targetId,
      c.moderatorId,
      ...c.edits.map((edit) => edit.editorId),
    ]),
  );
  const peopleById = new Map(people.map((person) => [person.id, person]));

  // Looked up in the list, so the panel follows edits and closes with its case.
  const cases = data?.cases ?? [];
  const openCase = cases.find((modCase) => modCase.id === openId);

  const page = search.page ?? 1;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / CASES_PER_PAGE));
  const pastTheEnd = data !== undefined && !isPlaceholderData && page > totalPages;

  // Deleting the last case on the last page, or an old link, can leave us past
  // the end of the list, which would otherwise look like there are no cases.
  useEffect(() => {
    if (!pastTheEnd) return;
    void navigate({
      search: (prev) => ({ ...prev, page: totalPages > 1 ? totalPages : undefined }),
      replace: true,
    });
  }, [pastTheEnd, totalPages, navigate]);

  const goTo = (nextPage: number) =>
    void navigate({ search: (prev) => ({ ...prev, page: nextPage > 1 ? nextPage : undefined }) });
  const update = (change: CaseSearch) =>
    void navigate({ search: (prev) => ({ ...prev, ...change, page: undefined }) });
  const clearFilters = () =>
    void navigate({ search: (prev) => ({ order: prev.order, tab: prev.tab }) });

  /** What went wrong with one case, in words staff can act on. */
  const reportFailure = (title: string, modCase: ModCase, err: Error) => {
    const status = err instanceof ApiError ? err.status : undefined;
    const why =
      status === 404
        ? t("problem.gone")
        : status === 403
          ? t("problem.forbidden")
          : t("problem.retry");
    toast.error(title, { description: `#${modCase.number}: ${why}` });
  };

  const handleDelete = (modCase: ModCase) => {
    deleteMutation.mutate(modCase.id, {
      onSuccess: () => toast.success(t("toast.caseDeleted")),
      onError: (err) => {
        if (err instanceof ApiError && err.status === 409) {
          toast.error(t("deleteDialog.blockedTitle", { id: modCase.number }), {
            description: t("deleteDialog.blockedDesc"),
          });
          return;
        }
        reportFailure(t("toast.deleteFailed"), modCase, err);
      },
    });
  };

  const handleSave = async (modCase: ModCase, reason: string): Promise<boolean> => {
    try {
      await updateMutation.mutateAsync({ caseId: modCase.id, reason });
    } catch (err) {
      reportFailure(
        t("toast.updateFailed"),
        modCase,
        err instanceof Error ? err : new Error(String(err)),
      );
      return false;
    }
    setEditingCase(null);
    toast.success(t("toast.caseUpdated"));
    return true;
  };

  return (
    <div className="space-y-4">
      <CaseFilters guildId={guildId} search={search} onChange={update} onClear={clearFilters} />

      {search.user && (
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <MemberWarningsLink guildId={guildId} userId={search.user} />
          <Link
            to="/guild/$guildId/members/$userId"
            params={{ guildId, userId: search.user }}
            className="inline-flex items-center gap-2 text-sm text-accent"
          >
            <Icon name="description" size={16} />
            {t("common:history.title")}
          </Link>
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 p-4">
          {error instanceof ApiError && error.status === 403 ? (
            <p>{t("loadError.noAccess")}</p>
          ) : (
            <>
              <div>
                <p className="font-medium">{t("loadError.title")}</p>
                <p className="mt-1 text-text-muted">{t("loadError.desc")}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
                disabled={isFetching}
              >
                {t("common:actions.retry")}
              </Button>
            </>
          )}
        </Alert>
      )}

      {(data || !error) && (
        <div ref={listRef} tabIndex={-1} role="group" aria-label={t("cases")} className="focus:outline-none">
          <CaseList
            cases={pastTheEnd ? undefined : data?.cases}
            stale={isPlaceholderData}
            people={peopleById}
            canManage={can("moderation.cases.manage")}
            filtered={hasFilters(search)}
            filteredUser={search.user}
            order={search.order ?? "desc"}
            onOrderChange={(order) => update({ order: order === "asc" ? "asc" : undefined })}
            onClearFilters={clearFilters}
            onShowMember={(user) => update({ user })}
            openCase={openCase}
            onOpen={(modCase) => setOpenId(modCase.id)}
            onEdit={setEditingCase}
            onDelete={setDeletingCase}
          />
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-3">
          <Button
            variant="outline"
            size="sm"
            className="pointer-coarse:h-11"
            onClick={() => goTo(page - 1)}
            disabled={page <= 1}
          >
            {t("pagination.previous")}
          </Button>
          <span className="text-sm text-text-muted" aria-live="polite">
            {t("pagination.page", { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="pointer-coarse:h-11"
            onClick={() => goTo(page + 1)}
            disabled={page >= totalPages}
          >
            {t("pagination.next")}
          </Button>
        </div>
      )}

      <CasePanel
        guildId={guildId}
        modCase={openCase}
        cases={cases}
        people={peopleById}
        canManage={can("moderation.cases.manage")}
        onOpen={(modCase) => setOpenId(modCase.id)}
        onClose={() => setOpenId(undefined)}
        onEdit={setEditingCase}
        onDelete={setDeletingCase}
      />
      <EditCaseDialog
        modCase={editingCase}
        saving={updateMutation.isPending}
        onClose={() => setEditingCase(null)}
        onSave={handleSave}
      />
      <DeleteCaseDialog
        modCase={deletingCase}
        people={peopleById}
        onClose={() => setDeletingCase(null)}
        onConfirm={handleDelete}
        returnFocusTo={listRef}
      />
    </div>
  );
}
