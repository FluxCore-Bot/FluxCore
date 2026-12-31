import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { RULE_TEMPLATES, type RuleTemplate } from "../lib/templates";

/** Ready-made rules to start from. */
export function TemplateGallery({ onPick, columns }: { onPick: (template: RuleTemplate) => void; columns?: boolean }) {
  const { t } = useTranslation("rules");
  return (
    <ul className={`grid gap-2 ${columns ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
      {RULE_TEMPLATES.map((template) => (
        <li key={template.labelKey}>
          <button
            type="button"
            onClick={() => onPick(template)}
            className="flex h-full w-full items-start gap-3 rounded-lg bg-surface-low p-4 text-start transition-colors glass-edge hover:bg-surface-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon name={template.icon} size={18} className="mt-0.5 shrink-0 text-accent" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{t(template.labelKey)}</span>
              <span className="mt-0.5 block text-sm text-text-muted">{t(template.descriptionKey)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
