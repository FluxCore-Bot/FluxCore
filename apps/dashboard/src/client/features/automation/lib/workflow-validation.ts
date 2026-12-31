import type { ActionConfig, Constants, RuleStep } from "../../../shared/lib/schemas";
import { makeAutomationLabels } from "./labels";

/**
 * The translator shape workflow helpers actually call — structural rather
 * than i18next's TFunction, so callers pass the real `t` unchanged while
 * tests can hand in a plain `(key) => key` without any cast.
 */
export type TranslateFn = (key: string, params?: Record<string, unknown>) => string;

export interface ValidationIssue {
  nodeId: string;
  level: "error" | "warning";
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export function validateWorkflow(
  eventType: string,
  actions: ActionConfig[],
  name: string,
  constants: Constants | undefined,
  t: TranslateFn,
  steps?: RuleStep[],
  entryStepId?: string,
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!name.trim()) {
    issues.push({
      nodeId: "toolbar",
      level: "error",
      message: t("validation.nameRequired"),
    });
  }

  if (!eventType) {
    issues.push({
      nodeId: "trigger",
      level: "error",
      message: t("validation.noEventType"),
    });
  }

  // A step graph exists whenever there are steps; having an entry point is a
  // separate question, validated inside validateSteps (matches the canvas:
  // useWorkflowSteps/useWorkflowNodes render the step graph on `steps.length`
  // alone, independent of `entryStepId`).
  const isStepMode = !!steps?.length;

  if (isStepMode) {
    validateSteps(steps!, entryStepId, constants, t, issues);
  } else {
    validateLinearActions(actions, constants, t, issues);
  }

  return {
    valid: issues.filter((i) => i.level === "error").length === 0,
    issues,
  };
}

function validateLinearActions(
  actions: ActionConfig[],
  constants: Constants | undefined,
  t: TranslateFn,
  issues: ValidationIssue[],
) {
  const configured = actions.filter((a) => a.type);
  if (configured.length === 0) {
    issues.push({
      nodeId: "trigger",
      level: "error",
      message: t("validation.atLeastOneAction"),
    });
  }

  actions.forEach((action, i) => {
    const nodeId = `action-${i}`;
    validateAction(action, nodeId, t("validation.actionLabel", { index: i + 1 }), constants, t, issues);
  });
}

function validateSteps(
  steps: RuleStep[],
  entryStepId: string | undefined,
  constants: Constants | undefined,
  t: TranslateFn,
  issues: ValidationIssue[],
) {
  const configuredActionSteps = steps.filter(
    (s) => s.type === "action" && s.action.type,
  );

  if (configuredActionSteps.length === 0) {
    issues.push({
      nodeId: "trigger",
      level: "error",
      message: t("validation.atLeastOneAction"),
    });
  }

  if (!entryStepId) {
    issues.push({
      nodeId: "trigger",
      level: "error",
      message: t("validation.noEntryStep"),
    });
  }

  // Validate each step
  for (const step of steps) {
    const nodeId = `step-${step.id}`;

    if (step.type === "action") {
      validateAction(step.action, nodeId, t("validation.actionStepLabel", { id: step.id }), constants, t, issues);
    } else if (step.type === "condition") {
      if (!step.condition.value) {
        issues.push({
          nodeId,
          level: "warning",
          message: t("validation.conditionValueEmpty", { id: step.id }),
        });
      }
      if (!step.thenNext && !step.elseNext) {
        issues.push({
          nodeId,
          level: "warning",
          message: t("validation.conditionNoBranches", { id: step.id }),
        });
      }
    } else if (step.type === "delay") {
      if (step.delayMs < 1000 || step.delayMs > 300000) {
        issues.push({
          nodeId,
          level: "error",
          message: t("validation.delayOutOfRange", { id: step.id }),
        });
      }
      if (!step.next) {
        issues.push({
          nodeId,
          level: "warning",
          message: t("validation.delayNotConnected", { id: step.id }),
        });
      }
    }
  }

  // Check for unreachable steps (not connected from entry). Only meaningful
  // once there is an entry point — without one, every step would otherwise
  // be flagged unreachable, burying the one error (noEntryStep) that
  // actually matters.
  if (entryStepId) {
    const reachable = new Set<string>();
    const queue = [entryStepId];
    const stepMap = new Map(steps.map((s) => [s.id, s]));
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (reachable.has(id)) continue;
      reachable.add(id);
      const step = stepMap.get(id);
      if (!step) continue;
      if (step.type === "condition") {
        if (step.thenNext) queue.push(step.thenNext);
        if (step.elseNext) queue.push(step.elseNext);
      } else if ((step.type === "action" || step.type === "delay") && step.next) {
        queue.push(step.next);
      }
    }

    for (const step of steps) {
      if (!reachable.has(step.id)) {
        issues.push({
          nodeId: `step-${step.id}`,
          level: "warning",
          message: t("validation.stepUnreachable", { id: step.id }),
        });
      }
    }
  }
}

function validateAction(
  action: ActionConfig,
  nodeId: string,
  label: string,
  constants: Constants | undefined,
  t: TranslateFn,
  issues: ValidationIssue[],
) {
  if (!action.type) {
    issues.push({
      nodeId,
      level: "error",
      message: t("validation.noActionType", { label }),
    });
    return;
  }

  if (!constants) return;

  const fields = constants.actionTypeFields[action.type] ?? [];
  for (const field of fields) {
    if (!field.required) continue;

    const value = getNestedValue(action, field.key);
    if (value === undefined || value === null || value === "") {
      // An action missing a required field cannot execute — the bot has no
      // channel to post to, no role to add. Saving it produces a rule that
      // looks healthy in the list and silently never fires, so this is an
      // error (blocks Save), not advice. Genuinely advisory graph issues
      // (empty condition value, unconnected delay, unreachable step) stay
      // warnings so the error/warning split keeps meaning something.
      issues.push({
        nodeId,
        level: "error",
        message: t("validation.fieldRequired", {
          label,
          field: makeAutomationLabels(t, constants).fieldLabel(action.type, field.key, field.label),
        }),
      });
    }
  }
}

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function getNodeValidationState(
  nodeId: string,
  issues: ValidationIssue[],
): "valid" | "warning" | "error" | null {
  const nodeIssues = issues.filter((i) => i.nodeId === nodeId);
  if (nodeIssues.length === 0) return null;
  if (nodeIssues.some((i) => i.level === "error")) return "error";
  return "warning";
}
