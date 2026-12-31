import { useState, useMemo, useEffect } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  useRules,
  useCreateRule,
  useUpdateRule,
  useDeleteRule,
  useBulkRuleAction,
} from "../../../features/automation/hooks/useRules";
import { useConstants } from "../../../shared/hooks/useConstants";
import { useAnalytics } from "../../../features/overview/hooks/useAnalytics";
import { toast } from "sonner";
import { RuleList } from "../../../features/automation/components/RuleList";
import { TemplateGallery } from "../../../features/automation/components/TemplateGallery";
import type { RuleTemplate } from "../../../features/automation/lib/templates";
import { WorkflowEditor, type RuleDraft } from "../../../features/automation/workflow/WorkflowEditor";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatLine } from "../../../shared/components/StatLine";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Icon } from "../../../shared/components/Icon";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Sheet } from "../../../shared/ui/sheet";
import { formatNumber } from "../../../shared/lib/format";
import type { ActionRule } from "../../../shared/lib/schemas";
import { useAutomationLabels } from "../../../features/automation/lib/labels";

type SortOption = "priority" | "name" | "recent" | "status";

const SORTS: { value: SortOption; label: string }[] = [
  { value: "priority", label: "filter.priority" },
  { value: "name", label: "filter.name" },
  { value: "recent", label: "filter.lastFired" },
  { value: "status", label: "filter.status" },
];

function sortRules(rules: ActionRule[], sort: SortOption): ActionRule[] {
  return [...rules].sort((a, b) => {
    switch (sort) {
      case "priority":
        return b.priority - a.priority;
      case "name":
        return a.name.localeCompare(b.name);
      case "recent": {
        const aTime = a.lastFired ? new Date(a.lastFired).getTime() : 0;
        const bTime = b.lastFired ? new Date(b.lastFired).getTime() : 0;
        return bTime - aTime;
      }
      case "status":
        return (b.enabled ? 1 : 0) - (a.enabled ? 1 : 0);
      default:
        return 0;
    }
  });
}

export function RulesPage() {
  const { t } = useTranslation(["rules", "common"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { can } = usePermissions(guildId);
  const canManage = can("actions.rules.manage");
  // Changing several rules at once is a permission of its own.
  const canBulk = can("actions.rules.execute");
  const { data: rules = [], isLoading } = useRules(guildId);
  const { data: constants } = useConstants();
  const labels = useAutomationLabels(constants);
  // Only feeds two of the counters above the list, so its failure shows there.
  const { data: analytics } = useAnalytics(guildId, 7, false);
  const createRule = useCreateRule(guildId);
  const updateRule = useUpdateRule(guildId);
  const deleteRule = useDeleteRule(guildId);
  const bulkAction = useBulkRuleAction(guildId);

  const [showEditor, setShowEditor] = useState(false);
  const [editorDraft, setEditorDraft] = useState<RuleDraft | undefined>();
  const [editingRule, setEditingRule] = useState<ActionRule | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<ActionRule | null>(null);
  const [selectedRuleIds, setSelectedRuleIds] = useState<Set<number>>(new Set());
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("priority");

  const filteredRules = useMemo(() => {
    let result = rules;

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((r) => r.name.toLowerCase().includes(q));
    }

    if (eventFilter !== "all") {
      result = result.filter((r) => r.eventType === eventFilter);
    }

    if (statusFilter === "enabled") {
      result = result.filter((r) => r.enabled);
    } else if (statusFilter === "disabled") {
      result = result.filter((r) => !r.enabled);
    }

    return sortRules(result, sortBy);
  }, [rules, search, eventFilter, statusFilter, sortBy]);

  // Unique event types used across rules, ordered by their translated label
  // rather than by raw key so the dropdown reads alphabetically to the user.
  const usedEventTypes = useMemo(() => {
    const set = new Set(rules.map((r) => r.eventType));
    return Array.from(set).sort((a, b) =>
      labels.eventLabel(a).localeCompare(labels.eventLabel(b)),
    );
  }, [rules, constants]);

  // Deleting the last rule of a type removes its option, but the filter kept
  // its now-invisible value — leaving a control with no readable label and a
  // permanently empty list.
  useEffect(() => {
    if (eventFilter !== "all" && !usedEventTypes.includes(eventFilter)) {
      setEventFilter("all");
    }
  }, [eventFilter, usedEventTypes]);

  if (isLoading) return <PageSkeleton tabs={false} />;

  // Never act on a rule that a filter has hidden since it was ticked.
  const selectedIds = filteredRules.filter((rule) => selectedRuleIds.has(rule.id)).map((rule) => rule.id);

  const handleEdit = (rule: ActionRule) => {
    setEditingRule(rule);
    setEditorDraft(undefined);
    setShowEditor(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const removed = deleteTarget;
    try {
      await deleteRule.mutateAsync(removed.id);
      toast.success(t("toast.deleted"), {
        action: {
          label: t("common:actions.undo"),
          onClick: () => {
            createRule
              .mutateAsync({
                name: removed.name,
                eventType: removed.eventType,
                actions: removed.actions,
                ...(removed.steps?.length && removed.entryStepId
                  ? { steps: removed.steps, entryStepId: removed.entryStepId }
                  : {}),
                conditions: removed.conditions,
                priority: removed.priority,
                enabled: removed.enabled,
              })
              .then(() => toast.success(t("toast.ruleRestored")))
              .catch(() => toast.error(t("editor.genericError")));
          },
        },
      });
    } catch {
      toast.error(t("toast.deleteFailed"));
    }
    setDeleteTarget(null);
  };

  const handleToggle = async (rule: ActionRule) => {
    try {
      await updateRule.mutateAsync({
        ruleId: rule.id,
        data: { enabled: !rule.enabled },
      });
      toast.success(rule.enabled ? t("toast.disabled") : t("toast.enabled"));
    } catch {
      toast.error(t("toast.toggleFailed"));
    }
  };

  const handleDuplicate = async (rule: ActionRule) => {
    const baseName = rule.name.replace(/\s*\(copy(?:\s*\d+)?\)$/, "");
    const existingNames = new Set(rules.map((r) => r.name));
    let newName = `${baseName} (copy)`;
    let counter = 2;
    while (existingNames.has(newName)) {
      newName = `${baseName} (copy ${counter})`;
      counter++;
    }

    try {
      await createRule.mutateAsync({
        name: newName,
        eventType: rule.eventType,
        actions: rule.actions,
        ...(rule.steps?.length && rule.entryStepId
          ? { steps: rule.steps, entryStepId: rule.entryStepId }
          : {}),
        conditions: rule.conditions,
        priority: rule.priority,
        enabled: rule.enabled,
      });
      toast.success(t("toast.duplicated"));
    } catch {
      toast.error(t("toast.duplicateFailed"));
    }
  };

  const handleBulkEnable = async () => {
    try {
      await bulkAction.mutateAsync({
        ruleIds: selectedIds,
        action: "enable",
      });
      toast.success(t("toast.bulkEnabled", { count: selectedIds.length }));
      setSelectedRuleIds(new Set());
    } catch {
      toast.error(t("toast.bulkEnableFailed"));
    }
  };

  const handleBulkDisable = async () => {
    try {
      await bulkAction.mutateAsync({
        ruleIds: selectedIds,
        action: "disable",
      });
      toast.success(t("toast.bulkDisabled", { count: selectedIds.length }));
      setSelectedRuleIds(new Set());
    } catch {
      toast.error(t("toast.bulkDisableFailed"));
    }
  };

  const confirmBulkDelete = async () => {
    try {
      await bulkAction.mutateAsync({
        ruleIds: selectedIds,
        action: "delete",
      });
      toast.success(t("toast.bulkDeleted", { count: selectedIds.length }));
      setSelectedRuleIds(new Set());
    } catch {
      toast.error(t("toast.bulkDeleteFailed"));
    }
    setBulkDeleteConfirm(false);
  };

  const handleCloseEditor = () => {
    setShowEditor(false);
    setEditingRule(undefined);
    setEditorDraft(undefined);
  };

  const handleUseTemplate = (template: RuleTemplate) => {
    setShowTemplates(false);
    setEditingRule(undefined);
    setEditorDraft(template.buildDraft(t));
    setShowEditor(true);
  };

  if (showEditor) {
    return (
      <WorkflowEditor rule={editingRule} draft={editorDraft} readOnly={!canManage} onClose={handleCloseEditor} />
    );
  }

  const successRate = analytics?.summary.totalExecutions ? analytics.summary.successRate : undefined;
  const filtering = search !== "" || eventFilter !== "all" || statusFilter !== "all";
  const create = canManage && (
    <Button onClick={() => setShowEditor(true)}>
      <Icon name="add" size={16} />
      {t("createRule")}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            {canManage && rules.length > 0 && (
              <Button variant="outline" onClick={() => setShowTemplates(true)}>
                {t("templates.browse")}
              </Button>
            )}
            {create}
          </>
        }
      />

      {rules.length === 0 ? (
        <div className="space-y-4">
          <EmptyState icon="bolt" title={t("empty.title")} description={canManage ? t("empty.description") : undefined} />
          {canManage && <TemplateGallery columns onPick={handleUseTemplate} />}
        </div>
      ) : (
        <div className="space-y-4">
          <StatLine
            stats={[
              { label: t("stats.totalRules"), value: rules.length },
              { label: t("stats.active"), value: rules.filter((rule) => rule.enabled).length },
              {
                label: t("stats.executions7d"),
                value: analytics ? formatNumber(analytics.summary.totalExecutions) : "\u2014",
              },
              { label: t("stats.successRate"), value: successRate === undefined ? "\u2014" : `${successRate}%` },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Icon
                name="search"
                size={16}
                className="absolute inset-s-3 top-1/2 -translate-y-1/2 text-text-muted"
              />
              <Input
                aria-label={t("filter.searchPlaceholder")}
                placeholder={t("filter.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-9"
              />
            </div>
            <Select value={eventFilter} onValueChange={setEventFilter}>
              <SelectTrigger aria-label={t("filter.eventType")} className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("filter.allEvents")}</SelectItem>
                {usedEventTypes.map((eventType) => (
                  <SelectItem key={eventType} value={eventType}>
                    {labels.eventLabel(eventType)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger aria-label={t("filter.status")} className="w-[calc(50%-4px)] sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("filter.allStatus")}</SelectItem>
                <SelectItem value="enabled">{t("filter.enabled")}</SelectItem>
                <SelectItem value="disabled">{t("filter.disabled")}</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sortBy}
              onValueChange={(value) => setSortBy(SORTS.find((sort) => sort.value === value)?.value ?? sortBy)}
            >
              <SelectTrigger aria-label={t("filter.sortBy")} className="w-[calc(50%-4px)] sm:w-44">
                <span className="truncate">
                  <span className="text-text-muted">{t("filter.sortBy")}:</span> <SelectValue />
                </span>
              </SelectTrigger>
              <SelectContent>
                {SORTS.map((sort) => (
                  <SelectItem key={sort.value} value={sort.value}>
                    {t(sort.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {filtering && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setEventFilter("all");
                  setStatusFilter("all");
                }}
              >
                {t("filter.clear")}
              </Button>
            )}
            {filtering && (
              <p role="status" className="text-sm text-text-muted sm:ms-auto">
                {t("filter.showing", { filtered: filteredRules.length, total: rules.length })}
              </p>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-high px-4 py-2 glass-edge">
              <span role="status" className="me-auto text-sm font-medium">
                {t("bulk.selected", { count: selectedIds.length })}
              </span>
              <Button variant="ghost" size="sm" onClick={handleBulkEnable} disabled={bulkAction.isPending}>
                {t("bulk.enable")}
              </Button>
              <Button variant="ghost" size="sm" onClick={handleBulkDisable} disabled={bulkAction.isPending}>
                {t("bulk.disable")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => setBulkDeleteConfirm(true)}
                disabled={bulkAction.isPending}
              >
                {t("bulk.delete")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelectedRuleIds(new Set())}>
                {t("bulk.clear")}
              </Button>
            </div>
          )}

          {filteredRules.length === 0 ? (
            <EmptyState icon="search_off" title={t("noResults.title")} description={t("noResults.description")} />
          ) : (
            <RuleList
              rules={filteredRules}
              constants={constants}
              canManage={canManage}
              onEdit={handleEdit}
              onDelete={setDeleteTarget}
              onToggle={handleToggle}
              onDuplicate={handleDuplicate}
              selectedIds={canBulk ? selectedRuleIds : undefined}
              onSelectionChange={setSelectedRuleIds}
            />
          )}
        </div>
      )}

      <Sheet open={showTemplates} modal onClose={() => setShowTemplates(false)} title={t("templates.browse")}>
        <TemplateGallery onPick={handleUseTemplate} />
      </Sheet>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={t("deleteDialog.title")}
        description={t("deleteDialog.description", { name: deleteTarget?.name })}
        onConfirm={confirmDelete}
        confirmLabel={t("deleteDialog.confirm")}
        destructive
      />
      <ConfirmDialog
        open={bulkDeleteConfirm}
        onOpenChange={setBulkDeleteConfirm}
        title={t("bulkDeleteDialog.title")}
        description={t("bulkDeleteDialog.description", { count: selectedIds.length })}
        onConfirm={confirmBulkDelete}
        confirmLabel={t("bulkDeleteDialog.confirm")}
        destructive
      />
    </div>
  );
}
