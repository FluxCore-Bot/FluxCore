import { useState, useCallback, useMemo, useEffect, useRef, useId } from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { useParams } from "@tanstack/react-router";
import {
  ReactFlow,
  ControlButton,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  ReactFlowProvider,
  ConnectionMode,
  useNodesState,
  useEdgesState,
  type NodeMouseHandler,
  type ReactFlowInstance,
  type OnEdgesChange,
  type OnNodesChange,
  type Node,
  type Edge,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
import { useConstants } from "../../../shared/hooks/useConstants";
import { useCreateRule, useUpdateRule } from "../hooks/useRules";
import { useRuleDraft } from "../hooks/useRuleDraft";
import {
  RuleFormSchema,
  type ActionConditions,
  type ActionConfig,
  type ActionRule,
  type RuleStep,
} from "../../../shared/lib/schemas";
import { validateWorkflow } from "../lib/workflow-validation";
import { ApiError } from "../../../shared/lib/client";
import { toast } from "sonner";
import { TriggerNode } from "./nodes/TriggerNode";
import { ActionNode } from "./nodes/ActionNode";
import { ConditionNode } from "./nodes/ConditionNode";
import { DelayNode } from "./nodes/DelayNode";
import { NodeDetailPanel } from "./NodeDetailPanel";
import { useWorkflowNodes } from "./useWorkflowNodes";
import { useWorkflowSteps } from "./useWorkflowSteps";
import { useWorkflowKeyboard } from "./useWorkflowKeyboard";
import { useWorkflowContextMenu } from "./contextMenu/useWorkflowContextMenu";
import { WorkflowContextMenu } from "./contextMenu/WorkflowContextMenu";
import { buildContextMenuItems, parseNodeId } from "./contextMenu/buildItems";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Switch } from "../../../shared/ui/switch";
import { Alert } from "../../../shared/ui/alert";
import { Separator } from "../../../shared/ui/separator";
import { Icon } from "../../../shared/components/Icon";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Hint } from "../../../shared/ui/hint";
import { Popover, PopoverContent, PopoverTrigger } from "../../../shared/ui/popover";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";

export interface RuleDraft {
  name: string;
  eventType: string;
  actions: ActionConfig[];
  steps?: RuleStep[];
  entryStepId?: string;
  conditions: ActionConditions;
  priority: number;
  enabled: boolean;
}

interface WorkflowEditorProps {
  rule?: ActionRule;
  draft?: RuleDraft;
  /** For staff who may see rules but not change them. */
  readOnly?: boolean;
  onClose: () => void;
}

const nodeTypes = {
  triggerNode: TriggerNode,
  actionNode: ActionNode,
  conditionNode: ConditionNode,
  delayNode: DelayNode,
};

type SelectedNode =
  | { type: "trigger" }
  | { type: "action"; index: number }
  | { type: "step"; stepId: string };

function WorkflowEditorInner({ rule, draft, readOnly = false, onClose }: WorkflowEditorProps) {
  const { t } = useTranslation(["rules", "common", "errors"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: constants } = useConstants();
  const createRule = useCreateRule(guildId);
  const updateRule = useUpdateRule(guildId);
  const { saveDraft: saveDraftToStorage, loadDraft, clearDraft } = useRuleDraft(guildId, rule?.id);
  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);

  /**
   * Positions for nodes the user created at a specific spot (context-menu adds
   * and duplicates). Consumed by the node-sync effect the first time the node
   * appears, then cleaned up once it is part of `nodes`.
   */
  const pendingPositionsRef = useRef(new Map<string, { x: number; y: number }>());

  // Load saved draft on mount (only for new rules without an explicit draft)
  const savedDraft = !draft && !rule ? loadDraft() : null;
  const initialDraft = draft ?? savedDraft;

  const [name, setName] = useState(initialDraft?.name ?? rule?.name ?? "");
  const [eventType, setEventType] = useState(initialDraft?.eventType ?? rule?.eventType ?? "");
  const [conditions, setConditions] = useState<ActionConditions>(
    initialDraft?.conditions ?? rule?.conditions ?? {},
  );
  const [priority, setPriority] = useState(initialDraft?.priority ?? rule?.priority ?? 0);
  const [enabled, setEnabled] = useState(initialDraft?.enabled ?? rule?.enabled ?? true);
  const [error, setError] = useState("");
  const [selectedNode, setSelectedNode] = useState<SelectedNode | null>(null);
  const [draftRestored, setDraftRestored] = useState(!!savedDraft);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const emptyAction: ActionConfig = { type: "" };

  const {
    actions,
    steps,
    entryStepId,
    isStepMode,
    addAction,
    addConditionStep,
    addDelayStep,
    handleStepChange,
    handleStepRemove: rawStepRemove,
    handleConnect,
    handleEdgeRemoval,
    handleActionChange: rawActionChange,
    handleActionRemove: rawActionRemove,
    handleActionsRemove: rawActionsRemove,
    handleActionMove: rawActionMove,
    convertAndSeverEdges,
    duplicateNode,
    disconnectNode,
    setAsStart,
    snapshot,
    restore,
  } = useWorkflowSteps({
    initialSteps: initialDraft?.steps ?? rule?.steps,
    initialEntryStepId: initialDraft?.entryStepId ?? rule?.entryStepId,
    initialActions: initialDraft?.actions ?? (rule?.actions.length ? rule.actions : [{ ...emptyAction }]),
    constants,
  });

  // Wrap step/action handlers to also manage selectedNode
  const handleStepRemove = useCallback((stepId: string) => {
    rawStepRemove(stepId);
    setSelectedNode(null);
  }, [rawStepRemove]);

  const handleActionRemove = useCallback((index: number) => {
    rawActionRemove(index);
    setSelectedNode(null);
  }, [rawActionRemove]);

  const handleActionMove = useCallback((index: number, direction: "up" | "down") => {
    rawActionMove(index, direction);
    setSelectedNode((prev) => {
      if (prev?.type !== "action") return prev;
      const target = direction === "up" ? index - 1 : index + 1;
      // rawActionMove refuses an out-of-range swap, so the selection must not
      // move either — following it would point the panel at actions[-1].
      if (target < 0 || target >= actions.length) return prev;
      // The context menu can move an action other than the open one. Only the
      // two actions that actually swap change index; everything else is
      // untouched, and the panel must keep editing the record the user opened.
      if (prev.index === index) return { type: "action", index: target };
      if (prev.index === target) return { type: "action", index };
      return prev;
    });
  }, [rawActionMove, actions.length]);

  /**
   * Snapshot of the state the editor opened with, for the dirty check below.
   * Captured once — a ref, not state, so it never re-renders and never drifts.
   */
  const openedWithRef = useRef(
    JSON.stringify({ name, eventType, actions, steps, entryStepId, conditions, priority, enabled }),
  );

  const isDirty =
    JSON.stringify({ name, eventType, actions, steps, entryStepId, conditions, priority, enabled }) !==
    openedWithRef.current;

  // Auto-save draft on changes.
  //
  // Only for NEW rules: `loadDraft` is consulted solely when there is no
  // `rule`, so writing one while editing an existing rule produced an unread
  // draft that sat in localStorage until it expired — and gave the false
  // impression the edits were recoverable. They were not; the guard on close
  // is what actually protects them.
  useEffect(() => {
    if (rule) return;
    // Nothing worth restoring yet: the autosave otherwise fired 500ms after
    // mount with the untouched initial state, so the next "Create Rule" was
    // greeted by a "draft restored" banner for an empty draft.
    if (!isDirty) return;
    saveDraftToStorage({ name, eventType, actions, steps, entryStepId, conditions, priority, enabled });
  }, [rule, isDirty, name, eventType, actions, steps, entryStepId, conditions, priority, enabled, saveDraftToStorage]);

  // Leaving by the sidebar, the back button or closing the tab. Closing the
  // editor itself has its own question, because a new rule keeps a draft.
  const { prompt: leavePrompt } = useDiscardPrompt(isDirty);

  /** Close, but never silently drop unsaved work. */
  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  const validation = useMemo(
    () => validateWorkflow(eventType, actions, name, constants ?? undefined, t, steps, entryStepId),
    [eventType, actions, name, constants, t, steps, entryStepId],
  );

  const selectedNodeId = selectedNode
    ? selectedNode.type === "trigger"
      ? "trigger"
      : selectedNode.type === "step"
        ? `step-${selectedNode.stepId}`
        : `action-${selectedNode.index}`
    : null;

  // Declared here (rather than beside the rest of the context-menu handlers
  // below) because the ring highlight it drives into `useWorkflowNodes` needs
  // `contextMenu.contextMenuNodeId` before that call.
  const contextMenu = useWorkflowContextMenu();

  const { nodes: computedNodes, edges: computedEdges } = useWorkflowNodes({
    eventType,
    actions,
    steps,
    entryStepId,
    constants: constants ?? undefined,
    // The menu target owns the ring while the menu is open: with a panel
    // already open on node A, right-clicking node B must highlight B (the
    // node the menu's verbs will act on), not keep the ring on A. The panel
    // selection gets the ring back the moment the menu closes.
    selectedNodeId: contextMenu.contextMenuNodeId ?? selectedNodeId,
    conditions,
    onAddAction: addAction,
    validationIssues: validation.issues,
    t,
  });

  const [nodes, setNodes, onNodesChangeBase] = useNodesState(computedNodes);
  const [rfEdges, setEdges, onEdgesChangeBase] = useEdgesState(computedEdges);

  // Custom node change handler: intercept node removals from React Flow's
  // built-in delete key so they sync back to our actions/steps state.
  // Without this, React Flow removes the node visually but our data model
  // still has the action, causing it to reappear on the next sync.
  const onNodesChange: OnNodesChange = useCallback((changes) => {
    const removals = changes.filter((c) => c.type === "remove");
    if (removals.length > 0) {
      // A multi-select Delete arrives as several `remove` changes at once.
      // Applying them one at a time by index was wrong: each removal splices
      // the array, so from the second onward the index pointed at a different
      // action and the wrong nodes disappeared. Collect first, remove once.
      const actionIndices: number[] = [];
      const stepIds: string[] = [];
      for (const change of removals) {
        if (change.type !== "remove") continue;
        const nodeId = change.id;
        if (nodeId.startsWith("action-") && !isStepMode) {
          const index = parseInt(nodeId.split("-")[1], 10);
          if (!isNaN(index)) actionIndices.push(index);
        } else if (nodeId.startsWith("step-")) {
          stepIds.push(nodeId.slice(5));
        }
        // Ignore trigger/add-action node removals
      }
      if (actionIndices.length > 0) {
        rawActionsRemove(actionIndices);
        setSelectedNode(null);
      }
      for (const stepId of stepIds) handleStepRemove(stepId);
      // Don't pass removals to React Flow — our sync effect handles the visual update
      const nonRemovals = changes.filter((c) => c.type !== "remove");
      if (nonRemovals.length > 0) {
        onNodesChangeBase(nonRemovals);
      }
      return;
    }
    onNodesChangeBase(changes);
  }, [isStepMode, rawActionsRemove, handleStepRemove, onNodesChangeBase]);

  // Custom edge change handler: intercept edge removals and update step data
  const onEdgesChange: OnEdgesChange = useCallback((changes) => {
    const removals = changes.filter((c) => c.type === "remove");
    if (removals.length > 0) {
      if (isStepMode) {
        for (const change of removals) {
          if (change.type !== "remove") continue;
          const edge = rfEdges.find((e) => e.id === change.id);
          if (!edge) continue;
          handleEdgeRemoval(edge.source, edge.sourceHandle);
        }
      } else {
        // V1 mode: convert to step mode with deleted connections severed
        const removedIds = new Set(
          removals.filter((c) => c.type === "remove").map((c) => c.id),
        );
        convertAndSeverEdges(removedIds);
      }
    }
    const nonRemovals = changes.filter((c) => c.type !== "remove");
    if (nonRemovals.length > 0) {
      onEdgesChangeBase(nonRemovals);
    }
  }, [isStepMode, rfEdges, handleEdgeRemoval, convertAndSeverEdges, onEdgesChangeBase]);

  // Sync computed nodes/edges when data changes, preserving user-dragged
  // positions. A pending position must win over the previous position for
  // its id: duplicating a non-last linear action hands out an id
  // (`action-N+1`) an existing node already holds, and the cursor-relative
  // spot the user chose has to beat the position that id happened to carry.
  useEffect(() => {
    // Snapshot for the updater (which React may invoke later, or twice) and
    // drop the applied entries from the live ref right here, so a recycled
    // node id cannot inherit a stale position on a later sync.
    const pending = new Map(pendingPositionsRef.current);
    setNodes((prev) => {
      const posMap = new Map(prev.map((n) => [n.id, n.position]));
      return computedNodes.map((n) => ({
        ...n,
        position: pending.get(n.id) ?? posMap.get(n.id) ?? n.position,
      }));
    });
    for (const n of computedNodes) pendingPositionsRef.current.delete(n.id);
  }, [computedNodes, setNodes]);

  useEffect(() => {
    setEdges(computedEdges);
  }, [computedEdges, setEdges]);

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    if (node.id === "trigger") {
      setSelectedNode({ type: "trigger" });
    } else if (node.id.startsWith("step-")) {
      const stepId = node.id.replace("step-", "");
      setSelectedNode({ type: "step", stepId });
    } else if (node.id.startsWith("action-")) {
      const index = parseInt(node.id.split("-")[1], 10);
      setSelectedNode({ type: "action", index });
    }
  }, []);

  const handlePaneClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  /**
   * Read by `handleSelectionChange` at call time so that callback can keep a
   * stable identity — see the comment there for why that matters.
   */
  const contextMenuNodeIdRef = useRef(contextMenu.contextMenuNodeId);
  contextMenuNodeIdRef.current = contextMenu.contextMenuNodeId;

  // Open the detail panel when a node is activated by the keyboard (Tab to focus,
  // then Enter/Space to select). Mouse clicks are handled by onNodeClick; this
  // only reacts to single-node selection so multi-select drags are ignored.
  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: Node[]; edges: Edge[] }) => {
      // The context-menu ring is rendered via `selected: true` too (see the
      // `selectedNodeId` fallback fed into useWorkflowNodes), so React Flow's
      // own SelectionListener fires here on a plain right-click. Without this
      // guard that would open NodeDetailPanel underneath the menu.
      //
      // The guard reads a ref rather than the value itself, and this callback
      // takes no dependencies, both deliberately. React Flow's
      // SelectionListener keeps `onSelectionChange` in its own effect deps, so
      // any change of identity here re-runs that effect and re-delivers the
      // *current* selection. Depending on `contextMenuNodeId` therefore fired
      // this callback again the moment the menu closed — unguarded by then,
      // and while the node's `selected` flag was still stale, because the sync
      // effect that clears it had not run yet. The result was a panel opening
      // on every menu close, by any path. A stable identity leaves that effect
      // keyed on `[selectedNodes, edges]` alone, so it now runs only when the
      // selection genuinely changes.
      if (contextMenuNodeIdRef.current) return;
      if (selectedNodes.length !== 1) return;
      const node = selectedNodes[0];
      if (node.id === "trigger") {
        setSelectedNode({ type: "trigger" });
      } else if (node.id.startsWith("step-")) {
        setSelectedNode({ type: "step", stepId: node.id.replace("step-", "") });
      } else if (node.id.startsWith("action-")) {
        const index = parseInt(node.id.split("-")[1], 10);
        if (!isNaN(index)) setSelectedNode({ type: "action", index });
      }
    },
    [],
  );

  /** Validate whether a proposed connection is allowed */
  const isValidConnection = useCallback((connection: Edge | Connection): boolean => {
    let { source, target, sourceHandle, targetHandle } = connection;
    if (!source || !target) return false;
    // Normalise reversed connections (dragging from a target handle)
    if (sourceHandle === "target" || targetHandle === "source") {
      [source, target] = [target, source];
    }
    if (source === target) return false;
    if (source === "trigger") return target.startsWith("step-");
    if (target === "trigger") return source.startsWith("step-");
    if (target === "add-action") return false;
    if (!source.startsWith("step-") || !target.startsWith("step-")) return false;
    return true;
  }, []);

  const handleSubmit = useCallback(async () => {
    setError("");

    // The Save button is disabled while `!validation.valid`, but keyboard
    // submit (Ctrl+S) calls this directly — without this guard it would walk
    // straight past every validation error, including an entry-less step
    // graph, and persist it anyway.
    if (!validation.valid) return;

    const effectiveActions = isStepMode
      ? (steps ?? [])
          .filter((s): s is Extract<RuleStep, { type: "action" }> => s.type === "action")
          .map((s) => s.action)
      : actions;

    const configuredActions = effectiveActions.filter((a) => a.type);
    if (configuredActions.length === 0) {
      setError(t("form.atLeastOneAction"));
      return;
    }

    const formData = {
      name: name.trim(),
      eventType,
      actions: configuredActions,
      ...(isStepMode ? { steps, entryStepId } : {}),
      conditions,
      priority,
      enabled,
    };

    const result = RuleFormSchema.safeParse(formData);
    if (!result.success) {
      setError(t("errors:validation.invalidRequest"));
      return;
    }

    try {
      if (rule) {
        await updateRule.mutateAsync({ ruleId: rule.id, data: result.data });
        toast.success(t("toast.updated"));
      } else {
        await createRule.mutateAsync(result.data);
        toast.success(t("toast.created"));
      }
      clearDraft();
      onClose();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t("editor.genericError");
      setError(message);
    }
  }, [name, eventType, actions, steps, entryStepId, isStepMode, conditions, priority, enabled, rule, createRule, updateRule, onClose, clearDraft, t, validation.valid]);

  const saveBlockedId = useId();

  /**
   * Selects and centres the node an issue belongs to, so the issue list is a
   * way to reach the problem rather than just a description of it.
   */
  const focusIssueNode = useCallback((nodeId: string) => {
    const parsed = parseNodeId(nodeId);
    if (parsed?.kind === "trigger") setSelectedNode({ type: "trigger" });
    else if (parsed?.kind === "action") setSelectedNode({ type: "action", index: parsed.index });
    else if (parsed?.kind === "step") setSelectedNode({ type: "step", stepId: parsed.stepId });
    else return; // "toolbar" issues (e.g. the rule name) have no node
    const node = reactFlowInstance.current?.getNode(nodeId);
    if (node) {
      reactFlowInstance.current?.setCenter(node.position.x + 110, node.position.y + 40, {
        zoom: 1,
        duration: 300,
      });
    }
  }, []);

  const handleFitView = useCallback(() => {
    reactFlowInstance.current?.fitView({ padding: 0.3, duration: 300 });
  }, []);

  // Keyboard shortcuts
  const handleActionReset = useCallback((index: number) => {
    rawActionChange(index, { type: "" });
    setSelectedNode(null);
  }, [rawActionChange]);

  const addAt = useCallback(
    (add: () => string | null, position?: { x: number; y: number }) => {
      const nodeId = add();
      // No position (the trigger menu's plain "Add action") → auto-layout decides.
      if (nodeId && position) pendingPositionsRef.current.set(nodeId, position);
    },
    [],
  );

  const handleContextConfigure = useCallback((nodeId: string) => {
    const parsed = parseNodeId(nodeId);
    if (!parsed) return;
    if (parsed.kind === "trigger") setSelectedNode({ type: "trigger" });
    else if (parsed.kind === "action") setSelectedNode({ type: "action", index: parsed.index });
    else setSelectedNode({ type: "step", stepId: parsed.stepId });
  }, []);

  const handleContextDuplicate = useCallback((nodeId: string) => {
    const origin = nodes.find((n) => n.id === nodeId)?.position;
    const newNodeId = duplicateNode(nodeId);
    if (newNodeId && origin) {
      pendingPositionsRef.current.set(newNodeId, { x: origin.x + 40, y: origin.y + 60 });
    }
  }, [nodes, duplicateNode]);

  const handleContextMove = useCallback((nodeId: string, direction: "up" | "down") => {
    const parsed = parseNodeId(nodeId);
    if (parsed?.kind === "action") handleActionMove(parsed.index, direction);
  }, [handleActionMove]);

  const handleContextDelete = useCallback((nodeId: string) => {
    const parsed = parseNodeId(nodeId);
    if (!parsed || parsed.kind === "trigger") return;
    const snap = snapshot();
    if (parsed.kind === "action") {
      if (actions.length > 1) handleActionRemove(parsed.index);
      else handleActionReset(parsed.index);
    } else {
      handleStepRemove(parsed.stepId);
    }
    toast.success(t("contextMenu.nodeDeleted"), {
      action: {
        label: t("common:actions.undo"),
        // Clearing the selection is not cosmetic: `restore` swaps `actions`
        // wholesale, and anything the user selected in between (an action
        // added after the delete, say) can index past the restored array.
        // NodeDetailPanel's action branch would then render `undefined` and
        // throw — with no error boundary above this portal, that white-screens
        // the editor and takes the unsaved rule with it.
        onClick: () => {
          restore(snap);
          setSelectedNode(null);
        },
      },
    });
  }, [snapshot, restore, actions.length, handleActionRemove, handleActionReset, handleStepRemove, t]);

  const handleContextDeleteEdge = useCallback((edgeId: string) => {
    onEdgesChange([{ id: edgeId, type: "remove" }]);
  }, [onEdgesChange]);

  const contextSections = useMemo(() => {
    if (!contextMenu.menu || !constants) return [];
    return buildContextMenuItems(contextMenu.menu.target, {
      isStepMode,
      actions,
      maxActions: constants.maxActionsPerRule,
      steps,
      entryStepId,
      handlers: {
        onConfigure: handleContextConfigure,
        onDuplicate: handleContextDuplicate,
        onMove: handleContextMove,
        onSetAsStart: setAsStart,
        onDisconnect: disconnectNode,
        onDelete: handleContextDelete,
        onDeleteEdge: handleContextDeleteEdge,
        onAddAction: (position) => addAt(addAction, position),
        onAddCondition: (position) => addAt(addConditionStep, position),
        onAddDelay: (position) => addAt(addDelayStep, position),
        onFitView: handleFitView,
      },
    });
  }, [
    contextMenu.menu, constants, isStepMode, actions, steps, entryStepId,
    handleContextConfigure, handleContextDuplicate, handleContextMove,
    setAsStart, disconnectNode, handleContextDelete, handleContextDeleteEdge,
    addAt, addAction, addConditionStep, addDelayStep, handleFitView,
  ]);

  const contextMenuAriaLabel = useMemo(() => {
    const menu = contextMenu.menu;
    if (!menu) return "";
    if (menu.target.kind === "node") {
      return t("contextMenu.menuLabel", { label: menu.label ?? "" });
    }
    if (menu.target.kind === "edge") return t("contextMenu.edgeMenuLabel");
    return t("contextMenu.paneMenuLabel");
  }, [contextMenu.menu, t]);

  useWorkflowKeyboard({
    selectedNode,
    isStepMode,
    actionsLength: actions.length,
    contextMenuOpen: contextMenu.menu !== null,
    readOnly,
    onClose: requestClose,
    onDeselectNode: () => setSelectedNode(null),
    onSubmit: handleSubmit,
    onFitView: handleFitView,
    onAddAction: addAction,
    onActionRemove: handleActionRemove,
    onActionReset: handleActionReset,
    onActionMove: handleActionMove,
    onStepRemove: handleStepRemove,
    onOpenContextMenu: contextMenu.openFromKeyboard,
  });

  const isPending = createRule.isPending || updateRule.isPending;
  // React Flow brings its own English texts for these.
  const ariaLabelConfig = useMemo(
    () => ({
      "node.a11yDescription.default": t("editor.nodeHint"),
      "node.a11yDescription.keyboardDisabled": t("editor.nodeHint"),
      "edge.a11yDescription.default": t("editor.edgeHint"),
      "controls.ariaLabel": t("contextMenu.paneMenuLabel"),
      "controls.zoomIn.ariaLabel": t("editor.zoomIn"),
      "controls.zoomOut.ariaLabel": t("editor.zoomOut"),
      "minimap.ariaLabel": t("editor.miniMap"),
    }),
    [t],
  );
  const defaultViewport = useMemo(() => ({ x: 50, y: 20, zoom: 1 }), []);

  if (!constants) return <PageSkeleton />;

  const content = (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface-lowest">
      {/* Floating toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-low/90 px-3 py-2 backdrop-blur-sm sm:gap-3 sm:px-4 sm:py-2.5">
        <Button variant="ghost" size="sm" onClick={requestClose} className="gap-1.5">
          <Icon name="arrow_back" size={16} className="rtl:rotate-180" />
          <span className="hidden text-text-muted sm:inline">{t("editor.backToRules")}</span>
        </Button>

        <Separator orientation="vertical" className="h-5" />

        <Input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("editor.ruleNamePlaceholder")}
          aria-label={t("editor.ruleNamePlaceholder")}
          maxLength={50}
          disabled={readOnly}
          className="min-w-44 flex-1 sm:w-64 sm:flex-none"
        />

        <Hint text={t("editor.priorityTooltip")}>
          <label htmlFor="rule-priority" className="flex items-center gap-2 text-sm text-text-muted">
            {t("filter.priority")}
            <Input
              id="rule-priority"
              type="number"
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              min={0}
              max={100}
              disabled={readOnly}
              className="w-20"
            />
          </label>
        </Hint>

        <div className="flex items-center gap-2">
          <Switch
            aria-label={t("common:labels.enabled")}
            checked={enabled}
            disabled={readOnly}
            onCheckedChange={setEnabled}
          />
          <span className="text-sm text-text-muted">
            {enabled ? t("common:labels.enabled") : t("common:labels.disabled")}
          </span>
        </div>

        {!readOnly && <div className="flex flex-wrap items-center gap-2 sm:ms-auto">
          <Button
            variant="ghost"
            size="sm"
            onClick={addAction}
            disabled={
              isStepMode
                ? (steps?.filter((s) => s.type === "action").length ?? 0) >=
                  constants.maxActionsPerRule
                : actions.length >= constants.maxActionsPerRule
            }
          >
            <Icon name="add" size={16} />
            {t("editor.addAction")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={addConditionStep}
            // The server caps conditions at 3 and total steps at 10; without
            // the same ceiling here the rule was only rejected at save time,
            // in raw untranslated English, after the work was done.
            disabled={
              (steps?.filter((s) => s.type === "condition").length ?? 0) >= 3 ||
              (steps?.length ?? 0) >= 10
            }
          >
            <Icon name="call_split" size={16} className="text-warning" />
            {t("editor.addCondition")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={addDelayStep}
            disabled={(steps?.length ?? 0) >= 10}
          >
            <Icon name="schedule" size={16} className="text-text-muted" />
            {t("editor.addDelay")}
          </Button>
          <Separator orientation="vertical" className="h-5" />

          {/* Validation status.
              Previously a tooltip on a non-focusable div: keyboard and screen
              reader users had no way to read it, the disabled Save button gave
              no reason at all, and with five actions there was no way to tell
              WHICH one was incomplete without opening each. Now a popover on a
              real button, with each issue a link that selects its node. */}
          {validation.issues.length > 0 ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={`gap-1.5 ${validation.valid ? "text-warning" : "text-danger"}`}
                >
                  <Icon name={validation.valid ? "warning" : "error"} size={16} />
                  {t("editor.issues", { count: validation.issues.length })}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-2">
                <p className="px-2 pb-2 text-xs text-text-secondary">
                  {validation.valid
                    ? t("editor.issuesWarningHint")
                    : t("editor.issuesErrorHint")}
                </p>
                <ul className="space-y-0.5">
                  {validation.issues.map((issue, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => focusIssueNode(issue.nodeId)}
                        className="flex w-full items-start gap-1.5 rounded px-2 py-1.5 text-start text-xs hover:bg-surface-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Icon
                          name={issue.level === "error" ? "error" : "warning"}
                          size={12}
                          className={`mt-0.5 shrink-0 ${issue.level === "error" ? "text-danger" : "text-warning"}`}
                        />
                        {issue.message}
                      </button>
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          ) : name.trim() && eventType && actions.length > 0 ? (
            <div className="flex items-center gap-1.5 text-xs text-secondary">
              <Icon name="check_circle" size={16} />
              <span>{t("workflow.status.ready")}</span>
            </div>
          ) : null}

          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isPending || !validation.valid}
            // A disabled control with no announced reason is a dead end for
            // anyone who cannot see the issue count beside it.
            aria-describedby={!validation.valid ? saveBlockedId : undefined}
          >
            <Icon name={rule ? "save" : "check"} size={16} />
            {isPending ? t("form.saving") : rule ? t("form.update") : t("form.create")}
          </Button>
          {!validation.valid && (
            <span id={saveBlockedId} className="sr-only">
              {t("editor.saveBlocked", {
                count: validation.issues.filter((i) => i.level === "error").length,
              })}
            </span>
          )}
        </div>}
      </div>

      {/* Draft restored notice */}
      {draftRestored && (
        <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-text-muted">
          <span className="flex items-center gap-1.5">
            <Icon name="history" size={14} className="text-accent" />
            {t("editor.draftRestored")}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clearDraft();
                setDraftRestored(false);
                onClose();
              }}
            >
              {t("editor.discardDraftAction")}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("common:actions.close")}
              className="h-8 w-8"
              onClick={() => setDraftRestored(false)}
            >
              <Icon name="close" size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <Alert variant="destructive" className="mx-4 mt-3 mb-0">
          {error}
        </Alert>
      )}

      {/* Canvas — fills remaining space */}
      <div
        className="relative flex-1"
        dir="ltr"
        role="group"
        aria-label={t("editor.canvasLabel")}
      >
        <ReactFlow
          nodes={nodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={handleConnect}

          isValidConnection={isValidConnection}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={40}
          nodesFocusable={true}
          edgesFocusable={true}
          nodesConnectable={!readOnly}
          edgesReconnectable={!readOnly}
          elementsSelectable={true}
          onNodeClick={onNodeClick}
          onPaneClick={handlePaneClick}
          onSelectionChange={handleSelectionChange}
          onNodeContextMenu={readOnly ? undefined : contextMenu.openNodeMenu}
          onEdgeContextMenu={readOnly ? undefined : contextMenu.openEdgeMenu}
          onPaneContextMenu={readOnly ? undefined : contextMenu.openPaneMenu}
          onInit={(instance) => {
            reactFlowInstance.current = instance;
          }}
          ariaLabelConfig={ariaLabelConfig}
          defaultViewport={defaultViewport}
          fitView={false}
          deleteKeyCode={readOnly ? null : ["Backspace", "Delete"]}
          proOptions={{ hideAttribution: true }}
          className="!bg-surface-lowest"
          connectionLineStyle={{ stroke: "rgba(163, 166, 255, 0.4)", strokeWidth: 2 }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1}
            color="rgba(255,255,255,0.04)"
          />
          <Controls
            showInteractive={false}
            showFitView={false}
            className="rounded-lg! border-border! bg-surface-low! shadow-lg! [&>button]:border-border! [&>button]:bg-surface-low! [&>button]:fill-text-muted! [&>button:hover]:bg-surface-high!"
          >
            <Hint text={t("editor.fitToView")}>
              <ControlButton onClick={handleFitView} aria-label={t("editor.fitToView")}>
                <Icon name="fit_screen" size={12} className="fill-none! text-text-muted" />
              </ControlButton>
            </Hint>
          </Controls>
          <MiniMap
            nodeStrokeWidth={3}
            className="rounded-lg! border-border! bg-surface-low! max-sm:hidden!"
            maskColor="rgba(14, 14, 16, 0.8)"
          />
        </ReactFlow>

        {leavePrompt}
        <ConfirmDialog
          open={confirmDiscard}
          onOpenChange={setConfirmDiscard}
          title={t("editor.discardChangesTitle")}
          description={t("editor.discardChangesDescription")}
          confirmLabel={t("editor.discardChanges")}
          onConfirm={() => {
            clearDraft();
            onClose();
          }}
          destructive
        />

        {contextMenu.menu && (
          <WorkflowContextMenu
            open
            x={contextMenu.menu.x}
            y={contextMenu.menu.y}
            ariaLabel={contextMenuAriaLabel}
            sections={contextSections}
            onClose={contextMenu.close}
            onRestoreFocus={contextMenu.restoreFocus}
          />
        )}

        {/* Detail panel — slides in from right */}
        {selectedNode?.type === "trigger" && (
          <NodeDetailPanel
            type="trigger"
            eventType={eventType}
            constants={constants}
            guildId={guildId}
            readOnly={readOnly}
            conditions={conditions}
            onEventTypeChange={setEventType}
            onConditionsChange={setConditions}
            onClose={() => setSelectedNode(null)}
          />
        )}
        {selectedNode?.type === "action" && !isStepMode && (
          <NodeDetailPanel
            type="action"
            index={selectedNode.index}
            action={actions[selectedNode.index]}
            constants={constants}
            guildId={guildId}
            readOnly={readOnly}
            eventType={eventType}
            totalActions={actions.length}
            onActionChange={rawActionChange}
            onActionRemove={actions.length > 1 ? handleActionRemove : handleActionReset}
            onActionMove={handleActionMove}
            canRemove={true}
            onClose={() => setSelectedNode(null)}
          />
        )}
        {selectedNode?.type === "step" && steps && (
          <NodeDetailPanel
            type="step"
            stepId={selectedNode.stepId}
            steps={steps}
            constants={constants}
            guildId={guildId}
            readOnly={readOnly}
            eventType={eventType}
            onStepChange={handleStepChange}
            onStepRemove={handleStepRemove}
            onClose={() => setSelectedNode(null)}
          />
        )}
      </div>

      {/* Keyboard shortcuts hint */}
      <div className="flex items-center gap-4 border-t border-border bg-surface-low px-4 py-1.5 text-xs text-text-muted max-md:hidden pointer-coarse:hidden">
        <span>
          <kbd className="rounded bg-surface-lowest px-1 py-0.5 font-mono text-[10px]">Esc</kbd> {t("editor.shortcuts.close")}
        </span>
        {!readOnly && (
          <>
            <span>
              <kbd className="rounded bg-surface-lowest px-1 py-0.5 font-mono text-[10px]">Ctrl+S</kbd> {t("editor.shortcuts.save")}
            </span>
            <span>
              <kbd className="rounded bg-surface-lowest px-1 py-0.5 font-mono text-[10px]">Del</kbd> {t("editor.shortcuts.removeNode")}
            </span>
            <span>
              <kbd className="rounded bg-surface-lowest px-1 py-0.5 font-mono text-[10px]">A</kbd> {t("editor.shortcuts.addAction")}
            </span>
          </>
        )}
        <span>
          <kbd className="rounded bg-surface-lowest px-1 py-0.5 font-mono text-[10px]">Ctrl+Shift+F</kbd> {t("editor.shortcuts.fitView")}
        </span>
        {!readOnly && <span className="ms-auto">{t("editor.disconnectHint")}</span>}
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

export function WorkflowEditor(props: WorkflowEditorProps) {
  return (
    <ReactFlowProvider>
      <WorkflowEditorInner {...props} />
    </ReactFlowProvider>
  );
}
