import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { formatDuration } from "../../../moderation/lib/caseStatus";
import { Icon } from "../../../../shared/components/Icon";

export interface DelayNodeData {
  index: number;
  delayMs: number;
  label: string;
  validationState?: "valid" | "warning" | "error" | null;
  [key: string]: unknown;
}

function getBorderClass(
  selected: boolean | undefined,
  validationState: DelayNodeData["validationState"],
): string {
  if (validationState === "error") {
    return "border-danger/60 bg-danger/5";
  }
  if (selected) {
    return "border-text-muted/50 bg-surface-high shadow-[0px_0px_12px_0px_rgba(150,150,150,0.1)]";
  }
  return "border-text-muted/20 bg-surface-low";
}

/**
 * Non-colour signal for a node's validation state.
 *
 * Colour alone cannot carry this: a condition node's brand colour already IS
 * amber, so a "warning" border is indistinguishable from its normal styling —
 * and colour-only status fails WCAG 1.4.1 regardless. The data attribute also
 * gives the toolbar's issue list something to scroll to.
 */
function ValidationBadge({
  state,
}: {
  state: "valid" | "warning" | "error" | null | undefined;
}) {
  const { t } = useTranslation("rules");
  if (state !== "warning" && state !== "error") return null;
  return (
    <span
      role="img"
      aria-label={t(state === "error" ? "nodes.hasError" : "nodes.hasWarning")}
      className={`ms-auto ${state === "error" ? "text-danger" : "text-warning"}`}
    >
      <Icon name={state === "error" ? "error" : "warning"} size={14} />
    </span>
  );
}

function DelayNodeComponent({ data, selected }: NodeProps) {
  const { t, i18n } = useTranslation("rules");
  const { delayMs, label, validationState } = data as DelayNodeData;

  return (
    <>
      <Handle
        id="target"
        type="target"
        position={Position.Left}
        className="h-4! w-4! border-2! border-text-muted! bg-surface-high! after:absolute after:-inset-3.5 after:rounded-full after:content-['']"
      />
      <div
        role="group"
        data-validation={validationState ?? undefined}
        aria-label={t("nodes.ariaDelay", { label })}
        className={`min-w-[160px] max-w-[220px] rounded-lg border-2 px-4 py-3 transition-[background-color,border-color,box-shadow] ${getBorderClass(selected, validationState)}`}
      >
        <div className="mb-1.5 flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-text-muted/15">
            <Icon name="schedule" size={14} className="text-text-muted" />
          </div>
          <span className="section-label text-text-muted">
            {t("nodes.delay")}
          </span>
          <ValidationBadge state={validationState} />
        </div>
        <p className="text-sm font-medium text-text">{label}</p>
        <p className="mt-0.5 text-xs text-text-muted">
          {t("nodes.wait", { duration: formatDuration(delayMs / 1000, i18n.language) })}
        </p>
      </div>
      <Handle
        id="source"
        type="source"
        position={Position.Right}
        className="h-4! w-4! border-2! border-text-muted/50! bg-surface-high! after:absolute after:-inset-3.5 after:rounded-full after:content-['']"
      />
    </>
  );
}

export const DelayNode = memo(DelayNodeComponent);
