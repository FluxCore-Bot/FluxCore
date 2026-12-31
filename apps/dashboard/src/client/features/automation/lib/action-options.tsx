import { Icon } from "../../../shared/components/Icon";
import type { SearchableSelectOption } from "../../../shared/ui/searchable-select";
import type { Constants } from "../../../shared/lib/schemas";
import type { AutomationLabels } from "./labels";
import { ACTION_ICONS } from "./rule-icons";

/** Map the action-type constants into SearchableSelect options (icon + description as search keywords). */
export function buildActionTypeOptions(
  actionTypes: Constants["actionTypes"],
  labels: Pick<AutomationLabels, "actionLabel" | "actionDescription">,
): SearchableSelectOption[] {
  return Object.keys(actionTypes).map((value) => ({
    value,
    label: labels.actionLabel(value),
    keywords: labels.actionDescription(value),
    icon: <Icon name={ACTION_ICONS[value] ?? "bolt"} size={16} />,
  }));
}
