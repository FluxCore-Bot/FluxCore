import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { ListRow, ListTable, OpenButton } from "../../../shared/components/ListTable";
import { formatTimeAgo } from "../../../shared/lib/format";
import type { ActionRule, Constants } from "../../../shared/lib/schemas";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { Checkbox } from "../../../shared/ui/checkbox";
import { Hint } from "../../../shared/ui/hint";
import { Switch } from "../../../shared/ui/switch";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useAutomationLabels } from "../lib/labels";
import { isMisconfigured, ruleActions } from "../lib/misconfigured";
import { EVENT_ICONS } from "../lib/rule-icons";

/** Longer rules say how many steps follow; the editor shows them all. */
const SHOWN_ACTIONS = 2;

interface RuleListProps {
  rules: ActionRule[];
  constants: Constants | undefined;
  /** Whether rules can be switched, copied and deleted here. */
  canManage: boolean;
  onEdit: (rule: ActionRule) => void;
  onDelete: (rule: ActionRule) => void;
  onToggle: (rule: ActionRule) => void;
  onDuplicate: (rule: ActionRule) => void;
  /** Leave out for staff who may not change several rules at once. */
  selectedIds?: Set<number>;
  onSelectionChange?: (ids: Set<number>) => void;
}

export function RuleList({
  rules,
  constants,
  canManage,
  onEdit,
  onDelete,
  onToggle,
  onDuplicate,
  selectedIds,
  onSelectionChange,
}: RuleListProps) {
  const { t } = useTranslation(["rules", "common"]);
  const labels = useAutomationLabels(constants);

  function select(ruleId: number, selected: boolean) {
    const next = new Set(selectedIds);
    if (selected) next.add(ruleId);
    else next.delete(ruleId);
    onSelectionChange?.(next);
  }

  function what(rule: ActionRule) {
    const actions = ruleActions(rule);
    const more = Math.max(rule.steps?.length ?? 0, actions.length) - Math.min(actions.length, SHOWN_ACTIONS);
    return (
      <span className="flex flex-wrap items-center gap-x-1.5 xl:flex-nowrap xl:whitespace-nowrap">
        {actions.slice(0, SHOWN_ACTIONS).map((action, index) => (
          <span key={index} className="flex items-center gap-1.5">
            {index > 0 && <Icon name="arrow_forward" size={12} className="text-text-muted rtl:rotate-180" />}
            {action.type ? labels.actionLabel(action.type) : t("nodes.unconfigured")}
          </span>
        ))}
        {more > 0 && <span className="text-text-muted">{t("ruleList.steps", { count: more })}</span>}
      </span>
    );
  }

  return (
    <ListTable>
      <TableHeader>
        <TableRow>
          {selectedIds && (
            <TableHead className="w-10">
              <span className="sr-only">{t("ruleList.select")}</span>
            </TableHead>
          )}
          <TableHead>{t("filter.name")}</TableHead>
          <TableHead className="hidden md:table-cell">{t("form.eventType")}</TableHead>
          <TableHead className="hidden lg:table-cell">{t("form.actions")}</TableHead>
          <TableHead className="hidden md:table-cell">{t("filter.lastFired")}</TableHead>
          <TableHead className="hidden xl:table-cell">{t("filter.priority")}</TableHead>
          <TableHead>{t("filter.enabled")}</TableHead>
          {canManage && (
            <TableHead>
              <span className="sr-only">{t("common:actions.delete")}</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rules.map((rule) => (
          <ListRow key={rule.id} open={false} onOpen={() => onEdit(rule)}>
            {selectedIds && (
              <TableCell>
                <Checkbox
                  checked={selectedIds.has(rule.id)}
                  aria-label={t("ruleList.selectRule", { name: rule.name })}
                  onCheckedChange={(checked) => select(rule.id, checked === true)}
                />
              </TableCell>
            )}
            <TableCell>
              <OpenButton
                open={false}
                onOpen={() => onEdit(rule)}
                className="h-auto py-1.5 font-body text-sm whitespace-normal text-text"
              >
                {rule.name}
              </OpenButton>
              {isMisconfigured(rule, constants) && (
                <Hint text={t("ruleList.misconfiguredHint")}>
                  <Badge variant="warning" tabIndex={0} className="gap-1">
                    <Icon name="warning" size={12} />
                    {t("ruleList.misconfiguredBadge")}
                  </Badge>
                </Hint>
              )}
            </TableCell>
            <TableCell className="hidden md:table-cell">
              <span className="flex items-center gap-2 xl:whitespace-nowrap">
                <Icon name={EVENT_ICONS[rule.eventType] ?? "bolt"} size={16} className="shrink-0 text-text-muted" />
                {labels.eventLabel(rule.eventType)}
              </span>
            </TableCell>
            <TableCell className="hidden lg:table-cell">{what(rule)}</TableCell>
            <TableCell className="hidden whitespace-nowrap text-text-muted md:table-cell">
              {rule.lastFired ? formatTimeAgo(rule.lastFired) : t("ruleList.never")}
            </TableCell>
            <TableCell className="hidden text-text-muted tabular-nums xl:table-cell">{rule.priority}</TableCell>
            <TableCell>
              <Switch
                checked={rule.enabled}
                disabled={!canManage}
                aria-label={t(rule.enabled ? "ruleList.disableRuleNamed" : "ruleList.enableRuleNamed", {
                  name: rule.name,
                })}
                onCheckedChange={() => onToggle(rule)}
              />
            </TableCell>
            {canManage && (
              <TableCell>
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hidden h-8 w-8 sm:inline-flex pointer-coarse:h-11 pointer-coarse:w-11"
                    onClick={() => onDuplicate(rule)}
                    title={t("ruleList.duplicate")}
                    aria-label={`${t("ruleList.duplicate")}: ${rule.name}`}
                  >
                    <Icon name="content_copy" size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                    onClick={() => onDelete(rule)}
                    title={t("common:actions.delete")}
                    aria-label={`${t("common:actions.delete")}: ${rule.name}`}
                  >
                    <Icon name="delete" size={16} />
                  </Button>
                </div>
              </TableCell>
            )}
          </ListRow>
        ))}
      </TableBody>
    </ListTable>
  );
}
