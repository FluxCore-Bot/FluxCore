import type { ActionConfig, ActionRule, Constants } from "../../../shared/lib/schemas";

/** The value at "embed.title", or undefined. */
function valueAt(source: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, part) => (value && typeof value === "object" ? Reflect.get(value, part) : undefined),
      source,
    );
}

const lacksSomething = (action: ActionConfig, constants: Constants) =>
  !action.type ||
  (constants.actionTypeFields?.[action.type] ?? []).some(
    (field) => field.required && ["", null, undefined].some((empty) => valueAt(action, field.key) === empty),
  );

/** The actions a rule runs, wherever it keeps them. */
export function ruleActions(rule: ActionRule): ActionConfig[] {
  return rule.steps?.length
    ? rule.steps.flatMap((step) => (step.type === "action" ? [step.action] : []))
    : rule.actions;
}

/**
 * A saved rule can be dead: an action missing a required field never runs.
 * Older rules predate the check on saving, and the `/actions` command and the
 * API can still produce them.
 */
export function isMisconfigured(rule: ActionRule, constants: Constants | undefined): boolean {
  if (!constants) return false;
  const actions = ruleActions(rule);
  return actions.length === 0 || actions.some((action) => lacksSomething(action, constants));
}
